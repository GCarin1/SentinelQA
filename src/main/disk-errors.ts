const REASONS: Record<string, string> = {
  EACCES: 'Sem permissão para usar',
  EPERM: 'Sem permissão para usar',
  EROFS: 'Só é possível ler, e não gravar, em',
  ENOENT: 'Não foi encontrado o caminho',
  ENOTDIR: 'Não é uma pasta:',
  EBUSY: 'Outro programa está usando',
  ENAMETOOLONG: 'O caminho é longo demais:',
}

/** Erro do disco em palavras, com o caminho. Os outros erros seguem como estão. */
export function readable(error: unknown): unknown {
  if (!(error instanceof Error)) return error
  const { code = '', path, syscall } = error as NodeJS.ErrnoException
  if (code === 'ENOSPC') return new Error('O disco está cheio. Libere espaço e tente de novo.', { cause: error })
  // Um programa que não abriu também traz um caminho, e quem o chama já explica.
  if (!REASONS[code] || !path || syscall?.startsWith('spawn')) return error
  return new Error(`${REASONS[code]} ${path}`, { cause: error })
}
