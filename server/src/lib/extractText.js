const path = require('path');
// Import the parser file directly: the package's index.js runs a debug routine when loaded.
const pdfParse = require('pdf-parse/lib/pdf-parse.js');
const { HttpError } = require('./http');

const MAX_CHARS = 50000; // also caps AI cost later: the whole text is sent to the model
const PDF_MAGIC = Buffer.from('%PDF-');

// Turns an uploaded file into clean text, or throws a 400 with a user-safe reason.
// The file name and the browser-supplied MIME type are untrusted, so we also check the bytes.
async function extractText(buffer, originalName) {
  const ext = path.extname(originalName || '').toLowerCase();
  let text;

  if (ext === '.pdf') {
    if (!buffer.subarray(0, 5).equals(PDF_MAGIC)) throw new HttpError(400, 'This file is not a valid PDF');
    try {
      text = (await pdfParse(buffer)).text;
    } catch {
      throw new HttpError(400, 'Could not read this PDF. Only text-based PDFs are supported');
    }
  } else if (ext === '.txt') {
    if (buffer.includes(0)) throw new HttpError(400, 'This file is not a plain text file');
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(buffer); // also strips a BOM
    } catch {
      throw new HttpError(400, 'Text files must be UTF-8 encoded');
    }
  } else {
    throw new HttpError(400, 'Only .txt and .pdf files are accepted');
  }

  text = text.replace(/\r\n?/g, '\n').replace(/\u0000/g, '').trim();
  if (!text) throw new HttpError(400, 'No readable text found (scanned or image-only PDFs are not supported)');
  if (text.length > MAX_CHARS) throw new HttpError(400, `Document text is too long (max ${MAX_CHARS} characters)`);
  return text;
}

// Keep only the base name, no control characters, bounded length. Never used as a file path.
const safeFilename = (name) =>
  path.basename(String(name || 'upload')).replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 200) || 'upload';

module.exports = { extractText, safeFilename, MAX_CHARS };
