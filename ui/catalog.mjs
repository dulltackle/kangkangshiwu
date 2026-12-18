import first from './chapters/01.mjs'
import second from './chapters/02.mjs'

export const chapters = [
  first,
  second,
]
export const levels = chapters.flatMap(chapter => chapter.levels.map((level, index) => ({
  ...level, chapter, number: (chapter.number - 1) * 4 + index + 1
})))
