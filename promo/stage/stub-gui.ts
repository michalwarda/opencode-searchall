// Stand-ins for the parts of @opencode/plugin/gui the plugin imports.
import { createEffect, createSignal, on, onCleanup } from "solid-js"
import { createStore } from "solid-js/store"

export const Command = { name: "Command" }
export const Style = { name: "Style" }
export const Plugin = { define: <T>(definition: T) => definition }

export function createLatest<S, T>(source: () => S, fetch: (value: S, signal: AbortSignal) => Promise<T>) {
  const [state, setState] = createStore<{ latest: T | undefined; loading: boolean; error: unknown }>({
    latest: undefined,
    loading: false,
    error: undefined,
  })
  createEffect(
    on(source, (value) => {
      const controller = new AbortController()
      onCleanup(() => controller.abort())
      setState({ loading: true, error: undefined })
      fetch(value, controller.signal).then(
        (latest) => !controller.signal.aborted && setState({ latest: latest as never, loading: false }),
        (error) => !controller.signal.aborted && setState({ error, loading: false }),
      )
    }),
  )
  return state
}
