import first from './chapters/01.mjs'
import third from './chapters/03.mjs'

export const chapters = [
  first,
  third,
]
export const levels = chapters.flatMap(chapter => chapter.levels.map((level, index) => ({
  ...level, chapter, number: (chapter.number - 1) * 4 + index + 1
})))
