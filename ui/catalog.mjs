import first from './chapters/01.mjs'
import second from './chapters/02.mjs'
import third from './chapters/03.mjs'
import fourth from './chapters/04.mjs'
import fifth from './chapters/05.mjs'
import sixth from './chapters/06.mjs'
import seventh from './chapters/07.mjs'
import eighth from './chapters/08.mjs'
import ninth from './chapters/09.mjs'
import tenth from './chapters/10.mjs'

export const chapters = [
  first,
  second,
  third,
  fourth,
  fifth,
  sixth,
  seventh,
  eighth,
  ninth,
  tenth,
]
export const levels = chapters.flatMap(chapter => chapter.levels.map((level, index) => ({
  ...level, chapter, number: (chapter.number - 1) * 4 + index + 1
})))
