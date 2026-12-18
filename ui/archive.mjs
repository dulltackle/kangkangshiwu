import { levels } from './catalog.mjs'
import { badges } from './cabinet.mjs'
import { foods, recipes, devices, methods } from './recipes.mjs'
import { dishes } from '../examples/calendar.mjs'
import { validPersonal } from './personal.mjs'
import { validWeeks } from './week-plan.mjs'

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const entries = (value, test) => object(value) && Object.entries(value).every(([k, v]) => test(k, v))
const index = size => n => Number.isInteger(n) && n >= 0 && n < size
const bool = value => typeof value === 'boolean'
const text = value => typeof value === 'string'
const oneOf = (...options) => value => options.includes(value)
const optional = test => value => value === undefined || test(value)
const nullable = test => value => value === null || test(value)
const list = (test, size) => value => Array.isArray(value) && (size == null || value.length === size) && value.every(test)
const record = fields => value => object(value) && Object.keys(value).every(k => Object.hasOwn(fields, k)) &&
  Object.entries(fields).every(([k, test]) => test(value[k]))

const ingredient = index(foods.length)
const riceItem = oneOf('rice', 'chicken', 'carrot', 'broccoli', 'egg', 'potato')
const grams = lesson => value => entries(value, (key, amount) =>
  (lesson ? riceItem(key) : String(+key) === key && ingredient(+key)) &&
  (Number.isFinite(amount) || text(amount) && Number.isFinite(+amount)))

function recipe(a) {
  const lesson = a.lesson
  return record({
    lesson: bool, group: index(6), grams: grams(lesson), pick: nullable(lesson ? riceItem : ingredient),
    device: index(lesson ? 2 : devices.length), method: index(lesson ? 2 : methods.length),
    serving: optional(index(2)), preset: lesson ? oneOf(null) : nullable(index(recipes.length))
  })(a)
}

function sandbox(value) {
  const pair = { current: recipe, original: optional(nullable(recipe)) }
  const compatible = a => !a.original || a.original.lesson === a.current.lesson
  return record({ ...pair, history: list(a => record(pair)(a) && compatible(a)) })(value) && compatible(value)
}

function day(value) {
  return entries(value, (slot, meal) => slot === 'washTo' ? ['lunch', 'dinner'].includes(meal) :
    record({
      key: key => text(key) && Object.hasOwn(dishes, key) && dishes[key].slot === slot,
      percent: n => Number.isInteger(n) && n >= 5 && n <= 100 && n % 5 === 0
    })(meal))
}

const plate = { grams: grams(true), serving: index(2), device: optional(index(2)), method: optional(index(2)), pick: optional(riceItem) }
const number = nullable(Number.isFinite)
const bin = optional(oneOf('难度', '区域'))
const controls = {
  1: { read: optional(bool) },
  10: { wait: number, start: number, pack: number, later: number },
  11: { route: number, cook: number, wash: number },
  12: { batch: number },
  13: { grams: Number.isFinite },
  14: { eaten: number, first: number, second: number },
  15: { raw: bool, ship: bool, bone: bool, pack: bool },
  17: { pot: optional(bool), lid: optional(bool), cutlery: optional(bool), again: optional(bool) },
  18: { selected: optional(oneOf(null, 'oil', 'scrub', 'counter', 'sink', 'stove')), oil: bin, scrub: bin, counter: bin, sink: bin, stove: bin },
  22: { tried: optional(bool), method: optional(oneOf('蒸热版', '咖喱版')) },
  25: { fiber: Number.isFinite, sodium: Number.isFinite, extra: Number.isFinite, fat: Number.isFinite },
  26: plate,
  28: { ...plate, energy: optional(oneOf('4', '5')), protein: optional(oneOf('5', '3')), macros: optional(oneOf('4', '3～4')),
    fiber: optional(oneOf('2.16', '0.72')), vitamins: optional(oneOf('0', '0～5')), minerals: optional(oneOf('0～5', '5')),
    structure: optional(oneOf('2.5', '4')), limits: optional(oneOf('2.8～3.8', '3～4')), taste: optional(oneOf('沿用旧分', '重新试吃')) },
  30: { low: Number.isFinite, high: Number.isFinite },
  32: { lowTaste: optional(bool) },
  34: { boxes: list(index(2), 4), selected: optional(nullable(index(4))) },
  36: { days: list(nullable(day), 7), current: index(7), flags: list(bool, 7),
    selected: optional(oneOf(null, 'breakfast', 'lunch', 'dinner', 'snack')) }
}

function draft(level, game) {
  const fields = { ...controls[level.number] }
  const choice = options => oneOf(...options.map(item => item.text ?? item))
  level.fields?.forEach(({ options }, i) => { fields[i] = optional(choice(options)) })
  const prediction = choice(level.prediction)
  const answers = record({ ...fields, prediction: game.step === 'predict' ? optional(prediction) : prediction })
  return record({ step: oneOf('predict', 'work', 'review'), skip: optional(bool), answers, history: list(answers) })(game) &&
    (game.step !== 'review' || !level.validate?.(game.answers))
}

const note = value => text(value) && !/[<>]/.test(value)
const entry = record({ label: note, ok: bool, mistake: optional(record({ value: note, why: note })) })
const picks = value => Array.isArray(value) && value.length === 2 && nullable(index(4))(value[0]) && nullable(index(2))(value[1])
const event = record({ index: index(15), picks, history: list(picks), revealed: bool })

function progress(game) {
  const { stars, games, learning } = game
  const active = (key, test) => {
    const i = levels.findIndex(level => String(level.number) === key)
    return i >= 0 && (i === 0 || !!stars[levels[i - 1].number]) && test(levels[i])
  }
  return record({
    stars: value => entries(value, (key, count) => active(key, () => [1, 2, 3].includes(count))),
    games: value => entries(value, (key, item) => active(key, level => draft(level, item))),
    current: n => Number.isInteger(n) && active(String(n), () => n === 1 || games[n]),
    learning: optional(value => entries(value, (key, items) => active(key, () =>
      entries(items, (id, item) => /^(prediction|0|[1-9]\d*)$/.test(id) && entry(item))))),
    practice: optional(value => entries(value, (key, item) => learning?.[key] && active(key, level => draft(level, item)))),
    decoration: optional(id => Number.isInteger(id) && badges(stars).some(b => b.earned && b.decor === id)),
    eventPractice: optional(value => stars[24] && event(value)),
    eventChallenge: optional(value => stars[40] && event(value)),
    sandbox: optional(sandbox)
  })(game)
}

const archive = record({
  version: oneOf(1),
  settings: record({ music: bool, effects: bool, reduced: bool }),
  game: progress,
  personal: value => record({
    meals: Array.isArray, weeks: Array.isArray, mealDraft: optional(object), weekDraft: optional(object)
  })(value) && validPersonal(value) && validWeeks(value)
})

export function parseArchive(json) {
  const data = JSON.parse(json, (key, value) => {
    if (['__proto__', 'prototype', 'constructor'].includes(key)) throw Error()
    return value
  })
  if (!archive(data)) throw Error()
  return { ...data.game, ...data.personal, settings: data.settings }
}
