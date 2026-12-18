import first from './chapters/01.mjs'
import sixth from './chapters/06.mjs'

export const chapters = [
  first,
  sixth,
]
export const levels = chapters.flatMap(chapter => chapter.levels.map((level, index) => ({
  ...level, chapter, number: (chapter.number - 1) * 4 + index + 1
})))
