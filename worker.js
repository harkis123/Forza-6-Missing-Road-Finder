import { scan } from './scan.js';

self.onmessage = ({ data: { pixels, width, height, options } }) => {
  const result = scan(pixels, width, height, options);
  self.postMessage(result, [result.data.buffer]);
};
