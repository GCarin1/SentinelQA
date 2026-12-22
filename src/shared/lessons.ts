export interface LessonText {
  title: string
  content: string
}

/** Uma anotação da pasta de aprendizados. */
export interface Lesson extends LessonText {
  /** Nome do arquivo na pasta. */
  file: string
  /** Quem escreveu ou corrigiu por último. */
  origin: 'agente' | 'pessoa'
  /** Servidor em que o agente aprendeu. Vazio quando a pessoa escreveu. */
  place: string
}
