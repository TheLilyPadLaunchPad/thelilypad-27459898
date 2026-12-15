// A file import bypasses preview's Node-built-in externalization of bare names.
import { Buffer as PackageBuffer } from '../../node_modules/buffer/index.js';

// npm buffer and current Node declarations describe the same byte API with
// different type versions. Use web3's Node shape, but always load browser bytes.
export const Buffer = PackageBuffer as unknown as typeof import('buffer').Buffer;