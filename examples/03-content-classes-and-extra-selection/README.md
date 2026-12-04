# 03: Content classes and extra fields

**Shows:** `exp_content_classes` (`ContentClassesInput`) and the option `extraSelection`.

```bash
npm run build && npm run examples -- 03
```

- Every node answers the same base fields (`id remoteId name classIdentifier className published modified url
  urlAlias language location { id parentId }`). `extraSelection` adds fields of your classes, for example
  `... on ng_recipe { intro { text } }`. It is written by you, never by the model, and checked with
  `checkSelection()` of `@exponentialcms/query` when the tools are created: braces must balance and the text may not
  close the selection.
- `exp_content_classes` reads `contentClasses` (identifier, name, description, container, and each field's
  identifier, name, datatype, required and translatable). The server allows it only for signed-in requests by
  default: a public read key gets `INTROSPECTION_DISABLED`.
