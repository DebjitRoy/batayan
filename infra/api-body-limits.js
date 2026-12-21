function handler(event) {
  var r = event.request;
  var length = r.headers['content-length'];
  var writes = r.method === 'POST' || r.method === 'PUT' || r.method === 'PATCH';
  if (r.headers['transfer-encoding'] || (!length && writes)) {
    return { statusCode: 411, statusDescription: 'Length Required' };
  }
  if (!length) return r;
  var post = (r.method === 'POST' && r.uri === '/api/posts') ||
             (r.method === 'PUT' && /^\/api\/posts\/[a-fA-F0-9]{24}$/.test(r.uri));
  var summary = r.method === 'POST' && r.uri === '/api/summary';
  // 50,000 Bengali characters in UTF-8 plus the JSON envelope.
  var limit = post ? 358400 : summary ? 163840 : 8192;
  if (length.multiValue || !/^[0-9]+$/.test(length.value) || Number(length.value) > limit) {
    return { statusCode: 413, statusDescription: 'Content Too Large' };
  }
  return r;
}
