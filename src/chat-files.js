// Local extraction only. Never pass a filename, File object or original document to the API.
const PdcFiles = (() => {
  const docs=[".docx",".pptx",".xlsx",".pdf",".txt",".md",".csv",".tsv",".json"];
  const images=[".png",".jpg",".jpeg",".webp"];
  const sectionLimit = 32000;
  const requestLimit = 192000;
  const maxText = 2000000;
  class AttachmentError extends Error {}
  const check = (test,message)=>{if(!test) throw new AttachmentError(message);};

  async function office(file,ext,signal) {
    const zip=await JSZip.loadAsync(await file.arrayBuffer());
    let available=20*1024*1024;
    const texts=[];
    let length=0;
    function append(text) {
      if(!text.trim()) return;
      length+=text.length+2;
      check(length<=maxText+2,quizText("Văn bản quá dài. Hãy tách tệp."));
      texts.push(text);
    }
    async function unpack(part) {
      signal?.throwIfAborted();
      const message=quizText("Phần văn bản quá lớn. Hãy tách tài liệu.");
      check(part && part._data?.uncompressedSize<=available,message);
      const xml=await new Promise((resolve,reject)=>{
        const stream=part.internalStream("uint8array"),decoder=new TextDecoder();
        let result="";
        stream.on("data",bytes=>{
          available-=bytes.length;
          if(available<0 || signal?.aborted) {
            stream.pause();
            reject(signal?.reason||new AttachmentError(message));return;
          }
          result+=decoder.decode(bytes,{stream:true});
        }).on("error",reject).on("end",()=>resolve(result+decoder.decode())).resume();
      });
      check(!/<!DOCTYPE/i.test(xml),quizText("Không đọc được định dạng tài liệu này."));
      return xml;
    }
    if(ext===".docx") {
      const doc=zip.file("word/document.xml");
      check(doc,quizText("Không tìm thấy nội dung Word. Hãy lưu lại ở dạng DOCX."));
      const extras=zip.file(/^word\/(?:(?:header|footer)\d+|footnotes|endnotes)\.xml$/);
      for(const part of [doc,...extras.sort((a,b)=>a.name.localeCompare(b.name))]) {
        append((await unpack(part)).split("</w:p>").map(readWordText).join("\n").trim());
      }
    } else {
      const parse=async part=>{
        const xml=new DOMParser().parseFromString(await unpack(part),"application/xml");
        check(!xml.querySelector("parsererror"),quizText("Cấu trúc tài liệu không hợp lệ."));
        return xml;
      };
      const nodes=(root,tag)=>Array.from(root.getElementsByTagNameNS("*",tag));
      const text=root=>nodes(root,"t").map(n=>n.textContent).join("");
      const slides=ext===".pptx";
      const root=slides?"ppt":"xl",main=slides?"presentation.xml":"workbook.xml";
      const book=await parse(zip.file(root+"/"+main));
      const rels=await parse(zip.file(root+"/_rels/"+main+".rels"));
      const paths=new Map(nodes(rels,"Relationship").filter(r=>r.getAttribute("TargetMode")!=="External")
        .map(r=>[r.getAttribute("Id"),r.getAttribute("Target")]));
      const dictionary=slides?null:zip.file("xl/sharedStrings.xml");
      const values=dictionary?nodes(await parse(dictionary),"si").map(text):[];
      const items=nodes(book,slides?"sldId":"sheet");
      check(items.length<=500,quizText("Tối đa 500 trang trình chiếu hoặc trang tính."));
      for(const [i,item] of items.entries()) {
        if(["hidden","veryHidden"].includes(item.getAttribute("state"))) continue;
        const target=paths.get(item.getAttribute("r:id"))||"";
        const path=target.startsWith("/")?target.slice(1):root+"/"+target;
        if(slides) {
          if(!/^ppt\/slides\/slide\d+\.xml$/.test(path)) continue;
          const doc=await parse(zip.file(path));
          if(["0","false"].includes(doc.documentElement.getAttribute("show"))) continue;
          const body=nodes(doc,"p").map(text).join("\n").trim();
          if(body) append("Trang "+(i+1)+"\n"+body);
        } else {
          if(!/^xl\/worksheets\/sheet\d+\.xml$/.test(path)) continue;
          const doc=await parse(zip.file(path));
          const start=texts.length;
          for(const row of nodes(doc,"row")) {
            if(["1","true"].includes(row.getAttribute("hidden"))) continue;
            const cells=[];
            for(const cell of nodes(row,"c")) {
              const type=cell.getAttribute("t"),raw=nodes(cell,"v")[0]?.textContent||"";
              const value=type==="inlineStr"?text(cell):type==="s"?(values[raw]||""):raw;
              if(!value) continue;
              const entry=(cell.getAttribute("r")||"")+" "+value;
              length+=entry.length+1;
              check(length<=maxText,quizText("Bảng có quá nhiều nội dung. Hãy tách tệp."));
              cells.push(entry);
            }
            if(cells.length) {
              if(start===texts.length) append(item.getAttribute("name")||"Trang tính "+(i+1));
              texts.push(cells.join("\t"));
            }
          }
        }
      }
    }
    return texts.join("\n\n");
  }

  async function pdf(file,signal,progress) {
    if(!pdfjsLib.GlobalWorkerOptions.workerSrc) pdfjsLib.GlobalWorkerOptions.workerSrc="vendor/pdf.worker.min.js";
    const task=pdfjsLib.getDocument({data:await file.arrayBuffer(),isEvalSupported:false});
    try {
      const doc=await task.promise;
      check(doc.numPages<=500,quizText("Hãy tách PDF thành các tệp tối đa 500 trang."));
      let text="",empty=0;
      for(let n=1;n<=doc.numPages;n++) {
        signal?.throwIfAborted();
        progress?.(n,doc.numPages);
        const page=await doc.getPage(n);
        const content=await page.getTextContent();
        const line=content.items.map(i=>(i.str||"")+(i.hasEOL?"\n":" ")).join("");
        if(!line.trim()) empty++;
        text+=line+"\n";
        page.cleanup();
        check(text.length<=maxText,quizText("PDF có quá nhiều chữ. Hãy tách tệp."));
      }
      check(text.trim(),quizText("PDF không có lớp chữ. Hãy gửi ảnh trang cần hỏi nếu AI hỗ trợ ảnh."));
      return {text,empty};
    } finally { await task.destroy(); }
  }

  async function image(file,vision) {
    check(vision,quizText("AI hiện tại chỉ đọc văn bản. Hãy gửi tài liệu có chữ."));
    const bitmap=await createImageBitmap(file);
    try {
      const scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height));
      const canvas=document.createElement("canvas");
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));
      canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      const ctx=canvas.getContext("2d");
      ctx.fillStyle="white";ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      const data=canvas.toDataURL("image/jpeg",0.86).split(",")[1];
      check(data && data.length<=3400000,quizText("Hãy chọn ảnh nhỏ hơn."));
      return {name:file.name,inlineData:{mimeType:"image/jpeg",data}};
    } finally {bitmap.close();}
  }

  function split(text,limit) {
    const chunks=[];
    for(let start=0;start<text.length;) {
      let end=Math.min(start+limit,text.length);
      if(end<text.length) {
        const line=text.lastIndexOf("\n",end-1);
        if(line>start+limit*0.75) end=line+1;
        if(/[\uD800-\uDBFF]/.test(text[end-1])) end--;
      }
      const chunk=text.slice(start,end);
      if(chunk.trim()) chunks.push(chunk);
      start=end;
    }
    return chunks;
  }

  async function read(file,vision,signal,progress) {
    const ext=file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
    check(docs.includes(ext) || images.includes(ext),quizText("Chọn DOCX, PPTX, XLSX, PDF, TXT, MD, CSV, TSV, JSON")+(vision?quizText(" hoặc ảnh PNG, JPEG, WebP."):"."));
    check(file.size && file.size<=20*1024*1024,quizText("Tệp trống hoặc vượt 20 MiB. Hãy kiểm tra và tách tệp nếu cần."));
    try {
      signal?.throwIfAborted();
      if(images.includes(ext)) return await image(file,vision);
      let text,empty=0;
      if([".docx",".pptx",".xlsx"].includes(ext)) text=await office(file,ext,signal);
      else if(ext===".pdf") ({text,empty}=await pdf(file,signal,progress));
      else {
        const bytes=new Uint8Array(await file.arrayBuffer());
        const encoding=bytes[0]===255 && bytes[1]===254?"utf-16le":bytes[0]===254 && bytes[1]===255?"utf-16be":"utf-8";
        text=new TextDecoder(encoding,{fatal:true}).decode(bytes);
      }
      text=text.replace(/data:image\/[\w.+-]+;base64,[\w+/=]+/gi,"[ảnh]").trim();
      check(text && !text.includes("\0"),quizText("Không đọc được chữ trong tệp này."));
      check(text.length<=maxText,quizText("Văn bản quá dài. Hãy tách tệp."));
      check(!PdcGuide.secret(text),quizText("Tệp có vẻ chứa thông tin xác thực. Hãy xóa thông tin này rồi gửi lại."));
      return {name:file.name,text,empty,chunks:split(text,sectionLimit),index:-1};
    } catch(e) {
      if(e.name==="AbortError") throw e;
      if(e.name==="PasswordException") throw new Error(quizText("Hãy chọn PDF không khóa."));
      if(e instanceof AttachmentError) throw e;
      throw new Error(quizText("Không mở được tệp. Hãy kiểm tra định dạng hoặc dán phần văn bản cần hỏi."));
    }
  }

  const selected=file=>file.index<0?file.text:file.chunks[file.index];
  function plan(files) {
    check(files.length<=4,quizText("Bạn có thể đính kèm tối đa 4 tệp."));
    const batches=[[]], encoder=new TextEncoder();
    let letters=0,bytes=0,images=0;
    files.forEach((file,index)=>{
      const parts=file.inlineData?[{inlineData:file.inlineData}]:split(selected(file),requestLimit).map(text=>({text}));
      for(const part of parts) {
        const size=encoder.encode(JSON.stringify(part)).byteLength;
        const chars=part.text?.length||0, image=part.inlineData?.data.length||0;
        // Keep space for the question, history, session and JSON framing.
        if(letters+chars>requestLimit || bytes+size>3800000 || images+image>3400000 || batches.at(-1).length>=4) {
          batches.push([]);letters=bytes=images=0;
        }
        letters+=chars;bytes+=size;images+=image;
        batches.at(-1).push({...part,source:index+1});
      }
    });
    check(batches.length<=64,quizText("Tài liệu cần quá nhiều lượt. Hãy chọn một phần hoặc gỡ bớt tệp."));
    if(batches.length===1) return [batches[0].map(({source,...part})=>part)];
    return batches;
  }
  return {read,plan,selected,requestLimit,accept:vision=>(vision?docs.concat(images):docs).join(",")};
})();
