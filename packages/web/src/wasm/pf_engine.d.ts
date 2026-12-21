export interface Module {
  HEAPU8: Uint8Array<ArrayBuffer>;
  HEAPF64: Float64Array;
  _pf_create_context(): number;
  _pf_destroy_context(p: number): void;
  _pf_stops(p: number, count: number, nearest: number): number;
  _pf_configure(...params: number[]): number;
  _pf_generate_map(...args: number[]): number;
  _pf_optimality(p: number): number;
  _pf_run_benchmark(p: number): number;
  _pf_run_search(p: number): number;
  _pf_alloc(size: number): number;
  _pf_free(p: number): void;
}
export default function create(options: {
  locateFile?: () => string;
  wasmBinary?: Uint8Array;
}): Promise<Module>;
