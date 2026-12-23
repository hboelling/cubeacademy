# Vendored CubeJS 1.3.2 solver core (MIT)
Source: the installed npm package cubejs@1.3.2, https://github.com/ldez/cubejs.
Only lib/cube.js and lib/solve.js are included. MIT license retained verbatim.
The original package depends unnecessarily on obsolete npm 6; the solver core uses no npm APIs. To remove the vulnerable, unrelated dependency tree, the algorithms and data tables are retained; only the outer CommonJS/global export/import wrappers are adapted to native ESM and an index re-export. No new solver algorithm or modifications to cube geometry.
Original SHA-256:
- lib/cube.js: 450a53a9acf5033fde7ca23be8fd08ac37d30f04c58aac63f053a1c05a7f5802
- lib/solve.js: faa0ccffca78f80a5fe7a197a9676af02d79d8ddece9cf3506154fea616fc445
Maintain the license, upstream provenance and automated cube/solver regression tests whenever updating these files.
