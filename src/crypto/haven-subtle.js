// Pure-JavaScript replacements for the WebCrypto operations Haven uses for
// its end-to-end encrypted DMs. Dopame's runtime only provides crypto.subtle
// digest, so this file installs a compatible subset backed by @noble.
//
// Key objects are plain, structured-cloneable objects: Haven stores them in
// IndexedDB, and native CryptoKey instances cannot be reconstructed there by
// a polyfill.
import { p256 } from '@noble/curves/nist.js'
import { sha256, sha512 } from '@noble/hashes/sha2.js'
import { pbkdf2 } from '@noble/hashes/pbkdf2.js'
import { hkdf } from '@noble/hashes/hkdf.js'
import { gcm } from '@noble/ciphers/aes.js'
import { randomBytes } from '@noble/hashes/utils.js'

const native = globalThis.crypto
const nativeSubtle = native && native.subtle
const enc = new TextEncoder()
const toU8 = (value) => value instanceof Uint8Array ? value : new Uint8Array(value)

function b64u(bytes) {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function unb64u(text) {
  const s = atob(String(text).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i)
  return out
}

function hashFor(name) {
  const n = String(name || 'SHA-256').toUpperCase()
  if (n === 'SHA-256') return sha256
  if (n === 'SHA-512') return sha512
  throw new Error('Unsupported hash: ' + name)
}

function keyData(key) {
  if (!key || !key._data) throw new TypeError('Not a key')
  return key._data
}

function makeKey(type, algorithm, extractable, usages, data) {
  return { type, algorithm, extractable, usages, _data: data }
}

function ecPublicRaw(jwk) {
  if (jwk._data && jwk._data.raw) return jwk._data.raw
  if (jwk.d) return p256.getPublicKey(unb64u(jwk.d), false)
  if (jwk.x && jwk.y) {
    const raw = new Uint8Array(65)
    raw[0] = 4
    raw.set(unb64u(jwk.x), 1)
    raw.set(unb64u(jwk.y), 33)
    return raw
  }
  throw new Error('EC key needs d or x/y')
}

function ecJwk(rawPublic, d, extractable, usages) {
  const jwk = {
    kty: 'EC',
    crv: 'P-256',
    x: b64u(rawPublic.slice(1, 33)),
    y: b64u(rawPublic.slice(33, 65)),
    ext: !!extractable,
    key_ops: usages ? [...usages] : [],
  }
  if (d) jwk.d = b64u(d)
  return jwk
}

function aesKeyBytes(key) {
  const data = keyData(key)
  if (data.raw) return data.raw
  throw new TypeError('AES key expected')
}

function importKey(format, keyMaterial, algorithm, extractable, usages) {
  const name = String(algorithm && algorithm.name || algorithm)
  if (format === 'raw') {
    const raw = toU8(keyMaterial)
    if (name === 'AES-GCM') return makeKey('secret', { name }, extractable, usages, { raw })
    if (name === 'PBKDF2' || name === 'HKDF') return makeKey('secret', { name }, extractable, usages, { raw })
    if ((name === 'ECDH' || name === 'ECDSA') && raw.length === 65) {
      return makeKey('public', { name, namedCurve: 'P-256' }, extractable, usages, { raw })
    }
    throw new Error('Unsupported raw import for ' + name)
  }
  if (format === 'jwk') {
    const jwk = keyMaterial
    if (name === 'ECDH' || name === 'ECDSA') {
      const raw = ecPublicRaw(jwk)
      if (jwk.d) {
        return makeKey('private', { name, namedCurve: 'P-256' }, extractable, usages, { d: unb64u(jwk.d), raw })
      }
      return makeKey('public', { name, namedCurve: 'P-256' }, extractable, usages, { raw })
    }
    if (name === 'AES-GCM') {
      return makeKey('secret', { name }, extractable, usages, { raw: unb64u(jwk.k) })
    }
    throw new Error('Unsupported jwk import for ' + name)
  }
  throw new Error('Unsupported key format: ' + format)
}

function exportKey(format, key) {
  const algorithm = key.algorithm.name
  if (format === 'raw') {
    if (algorithm === 'AES-GCM') return aesKeyBytes(key)
    if ((algorithm === 'ECDH' || algorithm === 'ECDSA') && key.type === 'public') return keyData(key).raw
    throw new Error('raw export is not supported for ' + algorithm + ' ' + key.type)
  }
  if (format === 'jwk') {
    if (algorithm === 'ECDH' || algorithm === 'ECDSA') {
      return ecJwk(ecPublicRaw(key), keyData(key).d, key.extractable, key.usages)
    }
    if (algorithm === 'AES-GCM') {
      return { kty: 'oct', k: b64u(aesKeyBytes(key)), ext: !!key.extractable, key_ops: [...key.usages] }
    }
    throw new Error('jwk export is not supported for ' + algorithm)
  }
  throw new Error('Unsupported key format: ' + format)
}

function generateKey(algorithm, extractable, usages) {
  const name = String(algorithm && algorithm.name || algorithm)
  if (name === 'ECDH' || name === 'ECDSA') {
    const d = p256.utils.randomSecretKey()
    const raw = p256.getPublicKey(d, false)
    return {
      privateKey: makeKey('private', { name, namedCurve: 'P-256' }, extractable, usages, { d, raw }),
      publicKey: makeKey('public', { name, namedCurve: 'P-256' }, extractable, usages, { raw }),
    }
  }
  if (name === 'AES-GCM') {
    const bits = Number(algorithm.length || 256)
    if (bits !== 128 && bits !== 192 && bits !== 256) throw new Error('Unsupported AES length: ' + bits)
    return makeKey('secret', { name, length: bits }, extractable, usages, { raw: randomBytes(bits / 8) })
  }
  throw new Error('Unsupported generateKey algorithm: ' + name)
}

function deriveBits(algorithm, baseKey, length) {
  const name = String(algorithm && algorithm.name || algorithm)
  const bits = Number(length || 0)
  if (!bits || bits % 8) throw new Error('deriveBits needs a whole number of bytes')
  if (name === 'PBKDF2') {
    const hash = hashFor(algorithm.hash)
    return pbkdf2(hash, aesKeyBytes(baseKey), toU8(algorithm.salt), {
      c: Number(algorithm.iterations), dkLen: bits / 8,
    })
  }
  if (name === 'HKDF') {
    const hash = hashFor(algorithm.hash)
    return hkdf(hash, aesKeyBytes(baseKey), toU8(algorithm.salt), toU8(algorithm.info), bits / 8)
  }
  if (name === 'ECDH') {
    const privateKey = keyData(baseKey)
    if (!privateKey.d) throw new Error('ECDH deriveBits needs a private key')
    const shared = p256.getSharedSecret(privateKey.d, ecPublicRaw(algorithm.public), true)
    return shared.slice(1, 1 + bits / 8)
  }
  throw new Error('Unsupported deriveBits algorithm: ' + name)
}

function deriveKey(algorithm, baseKey, derivedKeyType, extractable, keyUsages) {
  const target = String(derivedKeyType && derivedKeyType.name || derivedKeyType)
  if (target !== 'AES-GCM') throw new Error('Unsupported deriveKey target: ' + target)
  const bits = Number(derivedKeyType.length || 256)
  const raw = deriveBits(algorithm, baseKey, bits)
  return makeKey('secret', { name: 'AES-GCM', length: bits }, extractable, keyUsages, { raw })
}

function aesParams(algorithm) {
  return { iv: toU8(algorithm.iv), aad: algorithm.additionalData ? toU8(algorithm.additionalData) : undefined }
}

function encrypt(algorithm, key, data) {
  const name = String(algorithm && algorithm.name || algorithm)
  if (name !== 'AES-GCM') throw new Error('Unsupported encrypt algorithm: ' + name)
  const { iv, aad } = aesParams(algorithm)
  return gcm(aesKeyBytes(key), iv, aad).encrypt(toU8(data))
}

function decrypt(algorithm, key, data) {
  const name = String(algorithm && algorithm.name || algorithm)
  if (name !== 'AES-GCM') throw new Error('Unsupported decrypt algorithm: ' + name)
  const { iv, aad } = aesParams(algorithm)
  return gcm(aesKeyBytes(key), iv, aad).decrypt(toU8(data))
}

function ecPrivateScalar(key) {
  const data = keyData(key)
  if (!data.d) throw new Error('ECDSA sign needs a private key')
  return data.d
}

function sign(algorithm, key, data) {
  const name = String(algorithm && algorithm.name || algorithm)
  if (name !== 'ECDSA') throw new Error('Unsupported sign algorithm: ' + name)
  return p256.sign(toU8(data), ecPrivateScalar(key))
}

function verify(algorithm, key, signature, data) {
  const name = String(algorithm && algorithm.name || algorithm)
  if (name !== 'ECDSA') throw new Error('Unsupported verify algorithm: ' + name)
  return p256.verify(toU8(signature), toU8(data), ecPublicRaw(key))
}

async function digest(algorithm, data) {
  const name = String(algorithm && algorithm.name || algorithm).toUpperCase()
  if (nativeSubtle && typeof nativeSubtle.digest === 'function') {
    try { return await nativeSubtle.digest(name, data) } catch { /* fall through to JS */ }
  }
  const hash = name === 'SHA-512' ? sha512 : name === 'SHA-256' ? sha256 : null
  if (!hash) throw new Error('Unsupported digest: ' + algorithm)
  return hash(toU8(data))
}

const subtle = {
  digest,
  importKey,
  exportKey,
  generateKey,
  deriveBits,
  deriveKey,
  encrypt,
  decrypt,
  sign,
  verify,
  // Haven does not use these, but a missing property would make feature
  // checks think WebCrypto is incomplete.
  wrapKey: async () => { throw new Error('wrapKey is not implemented') },
  unwrapKey: async () => { throw new Error('unwrapKey is not implemented') },
}

function install() {
  if (globalThis.HavenSubtleInstalled) return
  globalThis.HavenSubtleInstalled = true
  const target = globalThis.crypto
  if (!target) return
  try {
    Object.defineProperty(Object.getPrototypeOf(target), 'subtle', {
      configurable: true,
      get: () => subtle,
    })
  } catch {
    try { Object.defineProperty(target, 'subtle', { configurable: true, get: () => subtle }) } catch { /* last resort below */ }
  }
  if (target.subtle !== subtle) globalThis.HavenSubtle = subtle
  globalThis.HavenSubtle = globalThis.HavenSubtle || subtle
}

install()
