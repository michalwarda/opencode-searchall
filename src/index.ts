import { Plugin } from "@opencode/plugin"
import { SearchAll } from "./rpc"
import { createStore, type SearchInput } from "./store"

/** RPC output must be plain JSON: drops the `undefined` properties the store leaves on optional fields. */
const json = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

export default Plugin.define({
  id: "searchall",
  async setup(ctx) {
    const options = (ctx.options ?? {}) as { source?: unknown; index?: unknown }
    const store = createStore({
      source: typeof options.source === "string" ? options.source : undefined,
      index: typeof options.index === "string" ? options.index : undefined,
    })

    await ctx.rpc.register(SearchAll, {
      search: async (input) => {
        const args = (input ?? {}) as Partial<SearchInput>
        return json(
          await store.search({
            query: typeof args.query === "string" ? args.query : "",
            sort: args.sort === "relevance" ? "relevance" : "recent",
            limit: typeof args.limit === "number" ? args.limit : undefined,
          }),
        )
      },
      status: async () => json(store.status()),
      rebuild: async () => {
        await store.rebuild()
        return json(store.status())
      },
    })

    // Build or catch up in the background, so the first search does not wait for it.
    void store.sync().catch((error: unknown) => console.error("[searchall] indexing failed:", error))
  },
})
