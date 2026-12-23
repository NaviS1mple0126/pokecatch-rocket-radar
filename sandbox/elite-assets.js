// 配队资源只在扩展页和计算线程内解压，不依赖网络。
export async function unpackBytes(encoded) {
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function unpackJson(encoded) {
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await unpackBytes(encoded)));
}
