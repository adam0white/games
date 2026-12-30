// The solo worker serializes saves and play. Only the tail can still
// change (holding a direction extends the last input). Seal older rows
// once. Keep the compressed bytes as ArrayBuffers. A large group of
// Blob objects stalled IndexedDB.put in WebKit during a long walk.
import { fnv1a } from '../../kit/seed.js';

const size=2048;
export class DamagedCopy extends Error {
  constructor(){super('The household is incomplete.');}
}
const incomplete=()=>{throw new DamagedCopy();};
const stamp=(header,{past,now})=>fnv1a(header+'\n'+JSON.stringify(past.map(p=>p.sum))+'\n'+now);

// Browser stream errors alone cannot distinguish damaged gzip from an
// interrupted read. Fingerprint each new section or resident copy just
// once, when compressed. A later save can reuse the bytes and fingerprint.
async function fingerprint(data){
  const sum=await crypto.subtle.digest('SHA-256',data);
  return Array.from(new Uint8Array(sum),n=>n.toString(16).padStart(2,'0')).join('');
}
export async function packText(raw){
  if(typeof CompressionStream==='undefined'||typeof DecompressionStream==='undefined')return {data:raw};
  const data=await new Response(new Response(raw).body.pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  return {data,gzipSum:await fingerprint(data)};
}
export async function unpackText(data,gzipSum){
  if(gzipSum!==undefined){
    if(!(data instanceof ArrayBuffer)||await fingerprint(data)!==gzipSum)incomplete();
  }else if(typeof data==='string')return data;
  // Older saves have no fingerprint. A missing gzip header proves damage.
  else if(data instanceof ArrayBuffer){
    const bytes=new Uint8Array(data);
    if(bytes.length<18||bytes[0]!==31||bytes[1]!==139||bytes[2]!==8)incomplete();
  }
  return new Response(new Response(data).body.pipeThrough(new DecompressionStream('gzip'))).text();
}

async function seal(rows){
  const raw=JSON.stringify(rows);
  return {sum:fnv1a(raw),...await packText(raw)};
}

async function read({sum,data,gzipSum}){
  const raw=await unpackText(data,gzipSum);
  if(sum!==fnv1a(raw))incomplete();
  const rows=JSON.parse(raw);
  if(!Array.isArray(rows)||rows.length!==size)incomplete();
  return rows;
}

// The cutoff counts the complete history, including sealed sections.
function history({look,legacyRows},moves){
  return legacyRows===undefined?{look,moves}:{look,moves,legacyRows};
}

export async function fold(header,record){
  const past=record.past?.slice()||[];
  let from=0;
  while(record.moves.length-from>size){
    past.push(await seal(record.moves.slice(from,from+size)));
    from+=size;
  }
  // Commit to the in-memory copy only after every section compressed.
  if(from){
    record.past=past;
    record.moves=record.moves.slice(from);
  }
  const now=JSON.stringify(history(record,record.moves));
  const moves={past,now};
  return {moves,sum:stamp(header,moves)};
}

export async function unfold(header,{moves,sum}){
  if(sum!==stamp(header,moves))incomplete();
  // Verify the complete primary while the backup is still available.
  for(const part of moves.past)await read(part);
  const record=JSON.parse(moves.now);
  if(!Array.isArray(record?.moves)||record.moves.length>size)incomplete();
  return {...record,past:moves.past};
}

// Only the explicit file transfer reconstructs the full input array.
export async function allMoves(record){
  if(!record.past?.length)return history(record,record.moves);
  const moves=[];
  for(const part of record.past)moves.push(...await read(part));
  for(const row of record.moves)moves.push(row);
  return history(record,moves);
}

export const rowCount=record=>(record.past?.length||0)*size+record.moves.length;
