import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, sign, X509Certificate, type KeyObject } from 'node:crypto'
import { isIP } from 'node:net'

/** Certificado e chave em PEM. */
export interface Pair {
  cert: string
  key: string
}

const DAY = 24 * 60 * 60 * 1000

function der(tag: number, ...parts: Buffer[]): Buffer {
  const body = Buffer.concat(parts)
  if (body.length < 0x80) return Buffer.concat([Buffer.from([tag, body.length]), body])
  const size = Buffer.from(body.length.toString(16).padStart(body.length > 0xff ? 4 : 2, '0'), 'hex')
  return Buffer.concat([Buffer.from([tag, 0x80 | size.length]), size, body])
}
const sequence = (...parts: Buffer[]) => der(0x30, ...parts)
const octets = (body: Buffer) => der(0x04, body)
const bits = (body: Buffer) => der(0x03, Buffer.from([0]), body)
const id = (hex: string) => der(0x06, Buffer.from(hex, 'hex'))
const TRUE = Buffer.from([0x01, 0x01, 0xff])

const COMMON_NAME = '550403'
const KEY_IDENTIFIER = '551d0e'
const KEY_USAGE = '551d0f'
const ALTERNATIVE_NAME = '551d11'
const BASIC_CONSTRAINTS = '551d13'
const AUTHORITY_IDENTIFIER = '551d23'
const EXTENDED_USAGE = '551d25'
const SERVER_AUTH = '2b06010505070301'
const ECDSA_SHA256 = sequence(id('2a8648ce3d040302'))

const nameOf = (text: string) => sequence(der(0x31, sequence(id(COMMON_NAME), der(0x0c, Buffer.from(text, 'utf8')))))
const time = (at: number) => der(0x17, Buffer.from(`${new Date(at).toISOString().replace(/[-:T]/g, '').slice(2, 14)}Z`))
const extension = (oid: string, critical: boolean, value: Buffer) => sequence(id(oid), ...(critical ? [TRUE] : []), octets(value))
const keyId = (key: KeyObject) => createHash('sha1').update(key.export({ type: 'spki', format: 'der' })).digest()

/** O nome em DER, igual ao que o próprio certificado traz. */
const subjectOf = (cert: string): Buffer => {
  const name = /^CN=(.*)$/m.exec(new X509Certificate(cert).subject)?.[1]
  if (!name) throw new Error('O certificado não tem nome.')
  return nameOf(name)
}

function issue(options: { subject: Buffer; issuer: Buffer; key: KeyObject; signer: KeyObject; from: number; to: number; extensions: Buffer[] }): string {
  // Positivo e sem zeros à esquerda, como o DER exige.
  const serial = randomBytes(16)
  serial[0] = (serial[0]! & 0x7f) | 0x40
  const body = sequence(
    der(0xa0, der(0x02, Buffer.from([2]))),
    der(0x02, serial),
    ECDSA_SHA256,
    options.issuer,
    sequence(time(options.from), time(options.to)),
    options.subject,
    options.key.export({ type: 'spki', format: 'der' }),
    der(0xa3, sequence(...options.extensions)),
  )
  const signed = sequence(body, ECDSA_SHA256, bits(sign('sha256', body, options.signer)))
  return `-----BEGIN CERTIFICATE-----\n${signed.toString('base64').replace(/.{1,64}/g, '$&\n')}-----END CERTIFICATE-----\n`
}

const newKeys = () => generateKeyPairSync('ec', { namedCurve: 'P-256' })
const pem = (key: KeyObject) => key.export({ type: 'pkcs8', format: 'pem' }) as string

/** Autoridade deste computador. Só assina os endereços que a pessoa escolheu, e vale um ano. */
export function createAuthority(now = Date.now()): Pair {
  const { privateKey, publicKey } = newKeys()
  // Um nome por autoridade: o Android a encontra pelo nome, e duas iguais se confundiriam.
  const subject = nameOf(`SentinelQA local ${randomBytes(4).toString('hex')}`)
  const cert = issue({
    subject,
    issuer: subject,
    key: publicKey,
    signer: privateKey,
    from: now - DAY,
    to: now + 365 * DAY,
    extensions: [
      extension(BASIC_CONSTRAINTS, true, sequence(TRUE, der(0x02, Buffer.from([0])))),
      // Assina certificados, e nada mais.
      extension(KEY_USAGE, true, der(0x03, Buffer.from([2, 0x04]))),
      extension(KEY_IDENTIFIER, false, octets(keyId(publicKey))),
    ],
  })
  return { cert, key: pem(privateKey) }
}

/** Certificado de um endereço, assinado pela autoridade. */
export function certificateFor(host: string, authority: Pair, now = Date.now()): Pair {
  const signer = createPrivateKey(authority.key)
  const { privateKey, publicKey } = newKeys()
  const address = isIP(host)
  if (address === 6) throw new Error('Um endereço IPv6 não pode ser aberto.')
  const name = address ? der(0x87, Buffer.from(host.split('.').map(Number))) : der(0x82, Buffer.from(host, 'ascii'))
  const cert = issue({
    // O nome comum aceita no máximo 64 caracteres. Quem vale é o nome alternativo.
    subject: nameOf(host.slice(0, 64)),
    issuer: subjectOf(authority.cert),
    key: publicKey,
    signer,
    from: now - DAY,
    to: now + 30 * DAY,
    extensions: [
      extension(BASIC_CONSTRAINTS, true, sequence()),
      extension(KEY_USAGE, true, der(0x03, Buffer.from([7, 0x80]))),
      extension(EXTENDED_USAGE, false, sequence(id(SERVER_AUTH))),
      extension(ALTERNATIVE_NAME, false, sequence(name)),
      extension(AUTHORITY_IDENTIFIER, false, sequence(der(0x80, keyId(createPublicKey(signer))))),
    ],
  })
  return { cert, key: pem(privateKey) }
}

/** O nome do arquivo que o Android procura na pasta de autoridades: o hash antigo do OpenSSL sobre o nome. */
export const androidFileName = (cert: string): string => `${createHash('md5').update(subjectOf(cert)).digest().readUInt32LE(0).toString(16).padStart(8, '0')}.0`

/** Falta menos de um dia, ou já venceu. */
export const expired = (cert: string, now = Date.now()): boolean => new Date(new X509Certificate(cert).validTo).getTime() - now < DAY
