import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { resolve, dirname, relative } from "node:path";
import ts from "typescript";

const root = resolve("src");
async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const lists = await Promise.all(entries.map((entry) => entry.isDirectory() ? walk(resolve(directory, entry.name)) : [resolve(directory, entry.name)]));
  return lists.flat().filter((path) => /\.tsx?$/.test(path));
}
const files = await walk(root);
for (const path of files) {
  const file = relative(root, path);
  const reactLayer = file.startsWith("react/");
  const source = ts.createSourceFile(path, await readFile(path, "utf8"), ts.ScriptTarget.Latest, true);
  function visit(node) {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      const specifier = node.moduleSpecifier;
      assert(ts.isStringLiteral(specifier), `${file}: static module path required`);
      if (specifier.text.startsWith("./") || specifier.text.startsWith("../")) {
        const target = relative(root, resolve(dirname(path), specifier.text));
        assert(!target.startsWith(".."), `${file}: import leaves library source`);
        assert(reactLayer || !target.startsWith("react/"), `${file}: core must not depend on React layer`);
      } else {
        assert(reactLayer && ["react", "react-dom", "react/jsx-runtime"].includes(specifier.text), `${file}: external dependency ${specifier.text}`);
      }
    }
    if (ts.isCallExpression(node)) assert(node.expression.kind !== ts.SyntaxKind.ImportKeyword, `${file}: dynamic imports are not part of this library`);
    if (ts.isIdentifier(node)) {
      const forbidden = reactLayer ? ["require", "process", "fetch", "localStorage", "sessionStorage"] : ["require", "process", "fetch", "window", "document", "localStorage", "sessionStorage"];
      assert(!forbidden.includes(node.text), `${file}: forbidden platform dependency ${node.text}`);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}
console.log(`Library boundary check passed for ${files.length} source files.`);
