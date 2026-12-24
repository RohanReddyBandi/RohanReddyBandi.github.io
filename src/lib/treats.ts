// How many treats everyone has fed the duck, all together. The site has
// nowhere to keep a number, so it's kept by Abacus, a free counter service
// (https://github.com/JasonLovesDoggo/abacus). It's only told "one more":
// nothing about who. To start again from zero, change NAME.

const COUNTER = 'https://abacus.jasoncameron.dev'
const NAME = 'duck-pond-q7x2m9'
const url = (what: string) => `${COUNTER}/${what}/${NAME}/${import.meta.env.DEV ? 'test' : 'treats'}`

/** The total, or null if the counter can't be reached */
async function ask(what: 'get' | 'hit') {
  try {
    const answer = await fetch(url(what), {
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      keepalive: what === 'hit', // it still counts if they leave right away
      signal: AbortSignal.timeout(8000),
    })
    if (what === 'get' && answer.status === 404) return 0 // nobody's fed it yet
    if (!answer.ok) return null
    const { value } = await answer.json()
    return Number.isSafeInteger(value) ? (value as number) : null
  } catch {
    return null
  }
}

export const treatsFed = () => ask('get')

/** One more */
export const addTreat = () => ask('hit')
