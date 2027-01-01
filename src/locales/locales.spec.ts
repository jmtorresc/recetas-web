import { describe, expect, it } from 'vitest'
import en from './en.json'
import es from './es.json'

type Messages = { [key: string]: string | Messages }

/** Todas las claves con su texto: «nav.home» → «Inicio». */
function flatten(messages: Messages, prefix = ''): Record<string, string> {
  return Object.assign(
    {},
    ...Object.entries(messages).map(([key, value]) =>
      typeof value === 'string' ? { [prefix + key]: value } : flatten(value, `${prefix}${key}.`),
    ),
  ) as Record<string, string>
}

const variables = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort()

describe('traducciones', () => {
  const spanish = flatten(es)
  const english = flatten(en)

  it('tienen las mismas claves en español y en inglés', () => {
    expect(Object.keys(english).sort()).toEqual(Object.keys(spanish).sort())
  })

  it('no dejan textos vacíos y usan las mismas variables', () => {
    for (const [key, text] of Object.entries(spanish)) {
      expect(text.trim(), key).not.toBe('')
      expect(english[key]?.trim(), key).not.toBe('')
      expect(variables(english[key] ?? ''), key).toEqual(variables(text))
    }
  })
})
