"use strict";

const blob = require("@vercel/blob");
const { createHandler, privateStore } = require("../server/sync.cjs");

module.exports = createHandler(process.env, privateStore(blob));
