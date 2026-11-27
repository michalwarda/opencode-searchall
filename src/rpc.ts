import { Rpc } from "@opencode/plugin/rpc"

// Served by the plugin's server part, called by its desktop UI. Also reachable over HTTP:
//
//   opencode api post /api/rpc/searchall/search --data '{"input":{"query":"lock timeout"}}'
//   opencode api post /api/rpc/searchall/status --data '{"input":{}}'
//   opencode api post /api/rpc/searchall/rebuild --data '{"input":{}}'

const status = {
  type: "object",
  properties: {
    ready: { type: "boolean" },
    syncing: { type: "boolean" },
    progress: {
      type: "object",
      properties: { done: { type: "number" }, total: { type: "number" } },
      required: ["done", "total"],
    },
    messages: { type: "number" },
    sessions: { type: "number" },
    error: { type: "string" },
  },
  required: ["ready", "syncing", "messages", "sessions"],
}

export const SearchAll = Rpc.define({
  id: "searchall",
  methods: {
    search: {
      input: {
        type: "object",
        properties: {
          query: { type: "string", description: 'Words to look for. Wrap a phrase in "double quotes".' },
          sort: { type: "string", enum: ["recent", "relevance"] },
          limit: { type: "number", description: "Most sessions to return. Defaults to 40." },
        },
        required: ["query"],
        additionalProperties: false,
      },
      output: {
        type: "object",
        properties: {
          sessions: { type: "array", items: { type: "object", additionalProperties: true } },
          total: { type: "number" },
          status,
        },
        required: ["sessions", "total", "status"],
      },
    },
    status: {
      input: { type: "object", additionalProperties: false },
      output: status,
    },
    rebuild: {
      input: { type: "object", additionalProperties: false },
      output: status,
    },
  },
  events: {},
})
