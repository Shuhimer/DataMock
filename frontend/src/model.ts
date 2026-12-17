import { z } from "zod";
export const column = z.object({
  name: z.string(),
  type: z.string(),
  rule: z.string(),
  params: z.record(z.string(), z.unknown()),
  dependencies: z.array(z.string()).default([]),
  unique: z.boolean().default(false),
  null_ratio: z.number().default(0),
  outlier_ratio: z.number().default(0),
  precision: z.number().default(2),
  length: z.number().default(12),
  minimum: z.number().nullable().default(null),
  maximum: z.number().nullable().default(null),
});
export const dataset = z.object({
  schema_version: z.literal(1),
  text_engine: z.enum(["classic-v1", "vector-v2"]).optional(),
  name: z.string(),
  description: z.string().default(""),
  rows: z.number().int().positive(),
  seed: z.number().int(),
  locale: z.enum(["en_US", "ko_KR", "ja_JP"]),
  columns: z.array(column).min(1),
  duplicate_ratio: z.number().default(0),
  shuffle: z.boolean().default(false),
  export: z.object({
    format: z.string(),
    filename: z.string(),
    delimiter: z.string(),
    encoding: z.string(),
    header: z.boolean(),
    compression: z.string(),
    date_format: z.string(),
    datetime_format: z.string(),
    null: z.string(),
  }),
});
export type DS = z.infer<typeof dataset>;
export type Col = z.infer<typeof column>;
export type Translate = (key: string) => string;
export type Preview = {
  rows: Record<string, any>[];
  outliers: string[][];
  statistics: Record<string, any>;
};
export type Catalog = {
  types: Record<string, string[]>;
  rules: Record<string, Record<string, any>>;
};
let subject: string | undefined;
export function bindSession(id?: string) {
  subject =
    id &&
    Array.from(new TextEncoder().encode(id), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
}
export async function api(path: string, body?: unknown, method?: string) {
  const res = await fetch("/api/v1/" + path, {
    method: method ?? (body ? "POST" : "GET"),
    headers: {
      "Content-Type": "application/json",
      ...(subject && path !== "session"
        ? { "X-DataMock-Subject": subject }
        : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const value = await res.json();
  if (!res.ok)
    throw Error(
      Array.isArray(value.detail)
        ? value.detail
            .map((x: any) => x.loc.slice(1).join(".") + " " + x.msg)
            .join(" · ")
        : value.detail || res.statusText,
    );
  return value;
}
export function save(ds: DS) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(ds, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = ds.name + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const blank = () =>
  column.parse({
    name: "column_1",
    type: "String",
    rule: "Random",
    params: {},
  });
export const newColumnName = (cols: Col[], base: string) => {
  let i = 1;
  while (cols.some((c) => c.name === base + i)) i++;
  return base + i;
};
