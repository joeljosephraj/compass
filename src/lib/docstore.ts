"use client";

import { createStore, del, get, set, values } from "idb-keyval";

// Full text of uploaded files lives in IndexedDB (it can be megabytes); only summaries go in the main store.
const store = typeof indexedDB !== "undefined" ? createStore("compass-docs", "texts") : undefined;

export interface DocText {
  id: string;
  moduleId: string;
  name: string;
  text: string;
}

export async function saveDocText(d: DocText) {
  if (store) await set(d.id, d, store);
}

export async function getDocText(id: string): Promise<DocText | undefined> {
  return store ? get<DocText>(id, store) : undefined;
}

export async function deleteDocText(id: string) {
  if (store) await del(id, store);
}

export async function allDocTexts(): Promise<DocText[]> {
  return store ? values<DocText>(store) : [];
}
