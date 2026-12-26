// Local extraction only. Never pass a filename, File object or original document to the API.
const PdcFiles = (() => {
  const allowed = [".docx",".pdf",".txt",".csv",".json",".png",".jpg",".jpeg",".webp"];
  const limit = 32000;
  const maxText = 2000000;
  class AttachmentError extends Error {}
  const check = (test,message)=>{if(!test) throw new AttachmentError(message);};

  async function word(file) {
    const zip=await JSZip.loadAsync(await file.arrayBuffer());
    const doc=zip.file("word/document.xml");
    check(doc,"Không tìm thấy nội dung Word. Hãy lưu lại ở dạng DOCX.");
    check(doc._data?.uncompressedSize<=8*1024*1024,"Phần văn bản Word quá lớn. Hãy tách tài liệu.");
    const xml=await doc.async("string");
    check(xml.length<=8*1024*1024 && !/<!DOCTYPE/i.test(xml),"Không đọc được định dạng Word này.");
    return xml.split("</w:p>").map(readWordText).join("\n");
  }

  async function pdf(file,signal) {
    if(!pdfjsLib.GlobalWorkerOptions.workerSrc) pdfjsLib.GlobalWorkerOptions.workerSrc="vendor/pdf.worker.min.js";
    const task=pdfjsLib.getDocument({data:await file.arrayBuffer(),isEvalSupported:false});
    try {
      const doc=await task.promise;
      check(doc.numPages<=150,"Hãy tách PDF thành các tệp tối đa 150 trang.");
      let text="";
      for(let n=1;n<=doc.numPages;n++) {
        signal?.throwIfAborted();
        const page=await doc.getPage(n);
        const content=await page.getTextContent();
        text+=content.items.map(i=>(i.str||"")+(i.hasEOL?"\n":" ")).join("")+"\n";
        page.cleanup();
        check(text.length<=maxText,"PDF có quá nhiều chữ. Hãy tách tệp.");
      }
      check(text.trim(),"PDF không có lớp chữ. Hãy gửi ảnh trang cần hỏi nếu AI hỗ trợ ảnh.");
      return text;
    } finally { await task.destroy(); }
  }

  async function image(file,vision) {
    check(vision,"AI hiện tại chỉ đọc văn bản. Hãy gửi tài liệu có chữ.");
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
      check(data && data.length<=3400000,"Hãy chọn ảnh nhỏ hơn.");
      return {name:file.name,inlineData:{mimeType:"image/jpeg",data}};
    } finally {bitmap.close();}
  }

  function split(text) {
    const chunks=[];
    for(let start=0;start<text.length;) {
      let end=Math.min(start+limit,text.length);
      if(end<text.length) {
        const line=text.lastIndexOf("\n",end-1);
        if(line>start+limit*0.75) end=line+1;
        if(/[\uD800-\uDBFF]/.test(text[end-1])) end--;
      }
      const chunk=text.slice(start,end).trim();
      if(chunk) chunks.push(chunk);
      start=end;
    }
    return chunks;
  }

  async function read(file,vision,signal) {
    const ext=file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
    check(allowed.includes(ext),"Chọn Word (.docx), PDF, TXT, CSV, JSON"+(vision?" hoặc ảnh PNG, JPEG, WebP.":"."));
    check(file.size && file.size<=12*1024*1024,"Tệp trống hoặc vượt 12 MB. Hãy kiểm tra và tách tệp nếu cần.");
    try {
      signal?.throwIfAborted();
      if(allowed.indexOf(ext)>=5) return await image(file,vision);
      let text;
      if(ext===".docx") text=await word(file);
      else if(ext===".pdf") text=await pdf(file,signal);
      else text=new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());
      text=text.replace(/data:image\/[\w.+-]+;base64,[\w+/=]+/gi,"[ảnh]").trim();
      check(text && !text.includes("\0"),"Không đọc được chữ trong tệp này.");
      check(text.length<=maxText,"Văn bản quá dài. Hãy tách tệp.");
      check(!PdcGuide.secret(text),"Tệp có vẻ chứa thông tin xác thực. Hãy xóa thông tin này rồi gửi lại.");
      return {name:file.name,chunks:split(text),index:0};
    } catch(e) {
      if(e.name==="AbortError") throw e;
      if(e.name==="PasswordException") throw new Error("Hãy chọn PDF không khóa.");
      if(e instanceof AttachmentError) throw e;
      throw new Error("Không mở được tệp. Hãy kiểm tra định dạng hoặc dán phần văn bản cần hỏi.");
    }
  }

  function payload(files) {
    check(files.length<=4,"Bạn có thể đính kèm tối đa 4 tệp.");
    let letters=0,bytes=0;
    return files.map(file=>{
      if(file.inlineData) {
        bytes+=file.inlineData.data.length;
        check(bytes<=3400000,"Tổng dung lượng ảnh quá lớn. Hãy gỡ bớt ảnh.");
        return {inlineData:file.inlineData};
      }
      const text=file.chunks[file.index];
      letters+=text.length;
      check(letters<=limit,"Tổng văn bản vượt 32.000 ký tự. Hãy gỡ bớt tệp hoặc chọn phần ngắn hơn.");
      return {text};
    });
  }
  return {read,payload,accept:vision=>(vision?allowed:allowed.slice(0,5)).join(",")};
})();
