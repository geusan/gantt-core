import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { resolve, dirname, relative } from "node:path";
import ts from "typescript";

const root = resolve("src");
const files = (await readdir(root)).filter((file) => file.endsWith(".ts"));
for (const file of files) {
  const path = resolve(root, file);
  const source = ts.createSourceFile(path, await readFile(path, "utf8"), ts.ScriptTarget.Latest, true);
  function visit(node) {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      const specifier = node.moduleSpecifier;
      assert(ts.isStringLiteral(specifier), `${file}: static module path required`);
      assert(specifier.text.startsWith("./") || specifier.text.startsWith("../"), `${file}: external dependency ${specifier.text}`);
      const target = relative(root, resolve(dirname(path), specifier.text));
      assert(!target.startsWith(".."), `${file}: import leaves core source`);
    }
    if (ts.isCallExpression(node)) {
      assert(node.expression.kind !== ts.SyntaxKind.ImportKeyword, `${file}: dynamic imports are not part of the core`);
    }
    if (ts.isIdentifier(node)) {
      assert(!["require", "process", "fetch", "window", "document", "localStorage"].includes(node.text), `${file}: forbidden platform dependency ${node.text}`);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}
console.log(`Core boundary check passed for ${files.length} source files.`);
