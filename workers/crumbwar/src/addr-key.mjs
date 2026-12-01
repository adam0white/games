// Cloudflare supplies the address. Use the URL parser to normalize hex and dotted IPv6 spellings.
export function addrKey(ip) {
  if (!ip.includes(':')) return ip;
  let host;
  try { host = new URL(`http://[${ip}]/`).hostname.slice(1, -1); }
  catch { return 'local'; }
  const [left, right] = host.split('::');
  const words = left ? left.split(':') : [];
  if (right !== undefined) {
    const tail = right ? right.split(':') : [];
    words.push(...Array(8 - words.length - tail.length).fill('0'), ...tail);
  }
  // An IPv4-mapped address and the IPv4 address it encodes share a limit.
  if (words.slice(0, 6).join(':') === '0:0:0:0:0:ffff') {
    const hi = parseInt(words[6], 16), lo = parseInt(words[7], 16);
    return [hi >>> 8, hi & 255, lo >>> 8, lo & 255].join('.');
  }
  return words.slice(0, 4).join(':') + '::';
}
