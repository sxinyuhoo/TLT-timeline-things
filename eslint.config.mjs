// 本地 lint 口径：对齐 Obsidian 官方上架审核（obsidianmd 插件 + typescript-eslint）。
// 为什么放在仓库里：之前这套配置散在个人缓存目录（~/.hermes/cache/scratch/tlt-lint），
// CI 跑不到、别人也复现不了——于是 0.11.0 里一条 Error 级规则被漏判、本地报了「0 error」，
// 官方审核直接打回。规则跟着仓库走，门禁才是真的门禁。
import tseslint from "typescript-eslint";
import obsidianmd from "eslint-plugin-obsidianmd";

export default [
  { ignores: ["node_modules/**", "main.js", "test/**", "tools/**", "docs/**", "sketches/**"] },
  ...tseslint.configs.recommended,
  ...obsidianmd.configs.recommended,
  {
    files: ["src/**/*.ts"],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    // 官方审核把「未使用的导入/变量」列进 Recommendations；本地提成 error，
    // 别让死代码再随版本出去
    files: ["src/**/*.ts"],
    rules: {
      "@typescript-eslint/no-unused-vars": "error",
    },
  },
];
