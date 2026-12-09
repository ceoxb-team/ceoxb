// Loads code straight from the website's own files, so the unit tests
// always test exactly what ships (no copies of the code in the tests).
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { stripTypeScriptTypes } from "node:module";
import { ROOT_DIR } from "./env.mjs";

export function readSource(file) {
  return fs.readFileSync(path.join(ROOT_DIR, file), "utf8");
}

// Pulls one named function out of a browser script (many helpers live
// inside page closures, where they can't be imported)
export function extractFunction(file, name, globals = {}) {
  const source = readSource(file);
  const start = source.search(new RegExp(String.raw`(async\s+)?function\s+${name}\s*\(`));
  if (start === -1) throw new Error(`${name} not found in ${file}`);

  let depth = 0;
  let end = source.indexOf("{", start);
  for (let i = end; i < source.length; i++) {
    if (source[i] === "{") depth++;
    if (source[i] === "}") depth--;
    if (depth === 0) { end = i + 1; break; }
  }

  const context = vm.createContext({ URL, Date, ...globals });
  vm.runInContext(source.slice(start, end), context);
  return context[name];
}

// Runs a whole browser script in a sandbox with stand-ins for the browser
export function loadScript(file, globals = {}) {
  const context = vm.createContext({ URL, console, ...globals });
  vm.runInContext(readSource(file), context);
  return context;
}

// Loads a Supabase Edge Function (Deno + TypeScript) and returns its
// request handler, with a fake Supabase client and fake network
export function loadEdgeFunction(name, { env = {}, createClient, fetch } = {}) {
  const file = `supabase/functions/${name}/index.ts`;
  const code = stripTypeScriptTypes(readSource(file))
    .replace(/^import .*$/m, "");

  let handler;
  const context = vm.createContext({
    Deno: {
      env: { get: (key) => env[key] },
      serve: (fn) => { handler = fn; },
    },
    createClient,
    fetch,
    Response, Request, Headers, URLSearchParams, AbortSignal,
    Number, Date, JSON, Math, Boolean, String, Object, Array, Promise,
    console: { log() {}, error() {}, warn() {} },
  });
  vm.runInContext(code, context, { filename: file });
  return handler;
}

// A tiny chainable stand-in for the Supabase query builder. Each call to
// from(table) returns the next queued result for that table.
export function fakeSupabase({ user = null, tables = {}, rpc = {}, auth = {} } = {}) {
  const calls = [];

  function builder(table) {
    const queue = tables[table] || [];
    const step = { table, ops: [] };
    calls.push(step);
    const result = () => (queue.length ? queue.shift() : { data: null, error: null });
    const chain = new Proxy({}, {
      get(_, prop) {
        if (prop === "then") {
          const value = result();
          return (resolve) => resolve(value);
        }
        if (prop === "maybeSingle" || prop === "single") {
          return () => Promise.resolve(result());
        }
        return (...args) => { step.ops.push([prop, ...args]); return chain; };
      },
    });
    return chain;
  }

  const client = {
    calls,
    from: builder,
    rpc: (name, args) => {
      calls.push({ rpc: name, args });
      return Promise.resolve(rpc[name] || { data: null, error: null });
    },
    auth: {
      getUser: async () => ({ data: { user } }),
      resetPasswordForEmail: async (...args) => {
        calls.push({ auth: "resetPasswordForEmail", args });
        return auth.reset || { error: null };
      },
      admin: {
        inviteUserByEmail: async (...args) => {
          calls.push({ auth: "inviteUserByEmail", args });
          return auth.invite || { data: { user: { id: "new-user-id" } }, error: null };
        },
        getUserById: async () => auth.getUserById || { data: { user: null }, error: null },
        listUsers: async () => auth.listUsers || { data: { users: [] }, error: null },
      },
    },
  };
  return client;
}

export function jsonRequest(body, { method = "POST", token = "", raw } = {}) {
  return new Request("https://example.test/functions/v1/fn", {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: method === "GET" || method === "OPTIONS" ? undefined : (raw ?? JSON.stringify(body)),
  });
}
