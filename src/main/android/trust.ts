import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Adb } from './adb'
import { androidFileName } from './certificate'

const STORE = '/system/etc/security/cacerts'
const DROP = '/data/local/tmp/sentinelqa-ca.pem'

/**
 * Põe a autoridade do SentinelQA entre as do sistema do emulador, sem mudar o aplicativo testado nem o disco do Android:
 * uma pasta em memória cobre a original, e some ao desfazer ou ao desligar. Só para o emulador do próprio SentinelQA.
 */
export async function trustInEmulator(adb: Adb, serial: string, cert: string): Promise<void> {
  const at = ['-s', serial]
  await adb.run([...at, 'root'])
  await adb.run([...at, 'wait-for-device'], 60_000)
  await untrustInEmulator(adb, serial)
  const folder = mkdtempSync(join(tmpdir(), 'sentinelqa-ca-'))
  try {
    // Só o certificado, que é público. A chave não sai do computador.
    const file = join(folder, 'ca.pem')
    writeFileSync(file, cert)
    await adb.run([...at, 'push', file, DROP])
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
  const target = `${STORE}/${androidFileName(cert)}`
  const steps = [
    'set -e',
    'copy=$(mktemp -d /data/local/tmp/sentinelqa-XXXXXX)',
    `label=$(ls -Zd ${STORE} | cut -d" " -f1)`,
    `cp ${STORE}/* $copy/`,
    `mount -t tmpfs -o mode=755 sentinelqa ${STORE}`,
    `cp $copy/* ${STORE}/`,
    `cp ${DROP} ${target}`,
    `chown root:root ${STORE}/*`,
    `chmod 644 ${STORE}/*`,
    `chcon $label ${STORE} ${STORE}/*`,
    `rm -rf $copy ${DROP}`,
    `ls ${target}`,
  ]
  const answer = await adb.run([...at, 'shell', steps.join('; ')])
  if (!answer.includes(target)) throw new Error(`O emulador não aceitou o certificado. ${answer.trim().slice(0, 200)}`.trim())
}

/** Devolve as autoridades originais do emulador. Repetir não faz mal. */
export async function untrustInEmulator(adb: Adb, serial: string): Promise<void> {
  await adb.run(['-s', serial, 'shell', `while grep -q "^sentinelqa ${STORE} " /proc/mounts; do umount -l ${STORE} || break; done`])
}
