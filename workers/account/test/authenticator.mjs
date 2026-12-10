// A software passkey for the Worker tests: it makes the same attestation and assertion bytes a real authenticator
// sends ("none" attestation, ES256), so the tests run the real verification in @simplewebauthn/server. CBOR comes from
// that library's own helper; nothing here parses a response.
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { isoCBOR } from '@simplewebauthn/server/helpers';

export const RP_ID = 'pocketpicnic.party';
export const ORIGIN = 'https://pocketpicnic.party';
const b64url = bytes => Buffer.from(bytes).toString('base64url');
const sha256 = data => createHash('sha256').update(data).digest();
const u32 = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };

export class Authenticator {
  // idLength: the credential id's size in bytes (16 by default; WebAuthn allows at most 1,023).
  constructor({ idLength = 16 } = {}) { this.credentials = []; this.idLength = idLength; }

  /** The browser's answer to register/options (or passkey/options). */
  create(options, { origin = ORIGIN, rpId = options.rp?.id ?? RP_ID, challenge = options.challenge, type = 'webauthn.create' } = {}) {
    const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const jwk = publicKey.export({ format: 'jwk' });
    const id = randomBytes(this.idLength);
    const cose = isoCBOR.encode(new Map([[1, 2], [3, -7], [-1, 1], [-2, Buffer.from(jwk.x, 'base64url')], [-3, Buffer.from(jwk.y, 'base64url')]]));
    const len = Buffer.alloc(2); len.writeUInt16BE(id.length);
    // Flags: user present, user verified, attested credential data.
    const authData = Buffer.concat([sha256(rpId), Buffer.from([0x45]), u32(0), Buffer.alloc(16), len, id, Buffer.from(cose)]);
    const attestation = isoCBOR.encode(new Map([['fmt', 'none'], ['attStmt', new Map()], ['authData', new Uint8Array(authData)]]));
    const credential = { id: b64url(id), privateKey, counter: 0, userHandle: options.user?.id ?? null };
    this.credentials.push(credential);
    return {
      id: credential.id, rawId: credential.id, type: 'public-key', authenticatorAttachment: 'platform', clientExtensionResults: {},
      response: { clientDataJSON: b64url(JSON.stringify({ type, challenge, origin, crossOrigin: false })), attestationObject: b64url(attestation), transports: ['internal', 'hybrid'] },
    };
  }

  /** The browser's answer to signin/options with one of this authenticator's passkeys. */
  get(options, { credential = this.credentials.at(-1), origin = ORIGIN, rpId = options.rpId ?? RP_ID, challenge = options.challenge, counter } = {}) {
    credential.counter = counter ?? credential.counter + 1;
    const authData = Buffer.concat([sha256(rpId), Buffer.from([0x05]), u32(credential.counter)]);
    const clientData = Buffer.from(JSON.stringify({ type: 'webauthn.get', challenge, origin, crossOrigin: false }));
    const signature = sign('sha256', Buffer.concat([authData, sha256(clientData)]), credential.privateKey);
    return {
      id: credential.id, rawId: credential.id, type: 'public-key', authenticatorAttachment: 'platform', clientExtensionResults: {},
      response: { clientDataJSON: b64url(clientData), authenticatorData: b64url(authData), signature: b64url(signature), userHandle: credential.userHandle },
    };
  }
}
