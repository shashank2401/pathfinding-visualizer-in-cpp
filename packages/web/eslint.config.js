import ts from 'typescript-eslint'
export default ts.config({ignores:['src/wasm/pf_engine.js']},...ts.configs.recommended)
