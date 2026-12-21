const fs = require('node:fs');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');

const MAX_BYTES = 512 * 1024;
const excluded = /^(?:\..*|node_modules|dist|build|coverage|vendor|jarvis_config\.json|jarvis_emails\.json|jarvis_personal\.json|.*\.(?:pem|pfx|key|p12))$/i;
const revision = content => createHash('sha256').update(content).digest('hex');

function inside(parent, child) {
  const relative = path.relative(parent, child);
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function projectDirectory(root, name) {
  if (typeof name !== 'string' || !name || /[\\/:]/.test(name) || excluded.test(name)) throw new Error('Invalid project name.');
  const base = fs.realpathSync(root);
  const directory = fs.realpathSync(path.join(base, name));
  if (!inside(base, directory) || !fs.statSync(directory).isDirectory()) throw new Error('Invalid project directory.');
  return directory;
}

function projectFile(directory, filename) {
  if (typeof filename !== 'string' || !filename || path.isAbsolute(filename) || filename.split(/[\\/]/).some(part => !part || excluded.test(part) || part.includes(':'))) {
    throw new Error('Choose a valid project file.');
  }
  const file = path.resolve(directory, filename);
  if (!inside(directory, file)) throw new Error('File is outside the project.');
  const parent = fs.realpathSync(path.dirname(file));
  if (parent !== directory && (!inside(directory, parent) || path.relative(directory, parent).split(path.sep).some(part => excluded.test(part)))) throw new Error('File is outside the project.');
  if (fs.existsSync(file)) {
    const real = fs.realpathSync(file);
    if (!inside(directory, real) || !fs.statSync(real).isFile() || fs.lstatSync(file).isSymbolicLink()) throw new Error('Choose a regular project file.');
  }
  return file;
}

function readFile(file) {
  if (fs.statSync(file).size > MAX_BYTES) throw new Error('File exceeds the 512 KB editor limit.');
  const bytes = fs.readFileSync(file);
  if (bytes.includes(0)) throw new Error('Binary files cannot be edited.');
  const content = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  return { content, revision: revision(bytes) };
}

function listFiles(directory) {
  const files = [];
  function walk(folder) {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      if (files.length >= 500) return;
      if (excluded.test(entry.name) || entry.isSymbolicLink()) continue;
      const item = path.join(folder, entry.name);
      if (entry.isDirectory()) walk(item);
      else if (entry.isFile()) files.push(path.relative(directory, item).split(path.sep).join('/'));
    }
  }
  walk(directory);
  return files;
}

function saveFile(file, content, expectedRevision) {
  if (typeof content !== 'string' || Buffer.byteLength(content) > MAX_BYTES || content.includes('\0')) throw new Error('Provide UTF-8 text under 512 KB.');
  if (fs.existsSync(file)) {
    const previous = readFile(file);
    if (expectedRevision && previous.revision !== expectedRevision) throw new Error('File changed on disk. Reopen it before saving.');
    if (previous.content.includes('\r\n') && !previous.content.replace(/\r\n/g, '').includes('\n')) {
      content = content.replace(/\r?\n/g, '\r\n');
    }
  } else if (expectedRevision) {
    throw new Error('File was removed. Reopen it before saving.');
  }
  const temporary = path.join(path.dirname(file), '.' + randomUUID() + '.tmp');
  try {
    fs.writeFileSync(temporary, content, { encoding: 'utf8', flag: 'wx' });
    fs.renameSync(temporary, file);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
  return revision(content);
}

module.exports = { projectDirectory, projectFile, readFile, listFiles, saveFile };
