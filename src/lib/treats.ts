// How many treats everyone has fed the duck, all together, live. The site has
// nowhere to keep a number, so it's kept by Abacus, a free counter service
// (https://github.com/JasonLovesDoggo/abacus). It's only told "one more":
// nothing about who. To start again from zero, change NAME.

const COUNTER = 'https://abacus.jasoncameron.dev'
const NAME = 'duck-pond-q7x2m9'
const RETRY = 30000 // ms
const url = (what: string) => `${COUNTER}/${what}/${NAME}/${import.meta.env.DEV ? 'test' : 'treats'}`

type Tell = (total: number) => void

function read(json: string, tell: Tell) {
  try {
    const { value } = JSON.parse(json)
    if (Number.isSafeInteger(value)) tell(value)
  } catch {
    // not a count
  }
}

/** Listens for the total: once straight away, then whenever anyone anywhere
 *  feeds the duck. It only listens while `on`, and the tab's in view. */
export function watchTreats(tell: Tell) {
  let line: EventSource | null = null
  let retry = 0
  let on = false
  const update = () => {
    const wanted = on && !document.hidden
    if (wanted === !!line) return
    clearTimeout(retry)
    line?.close()
    line = null
    if (!wanted) return
    const opened = (line = new EventSource(url('stream')))
    opened.onmessage = (e) => read(e.data, tell)
    opened.onerror = () => {
      // a dropped line reconnects by itself; a refused one needs asking again
      if (opened.readyState !== EventSource.CLOSED || opened !== line) return
      retry = window.setTimeout(() => {
        line = null
        update()
      }, RETRY)
    }
  }
  document.addEventListener('visibilitychange', update)
  return {
    listen(yes: boolean) {
      on = yes
      update()
    },
    stop() {
      on = false
      update()
      document.removeEventListener('visibilitychange', update)
    },
  }
}

/** One more */
export async function addTreat(tell: Tell) {
  try {
    const answer = await fetch(url('hit'), {
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      keepalive: true, // it still counts if they leave right away
      signal: AbortSignal.timeout(8000),
    })
    if (answer.ok) read(await answer.text(), tell)
  } catch {
    // can't be reached: this one goes uncounted
  }
}
