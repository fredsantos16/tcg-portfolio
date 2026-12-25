import openCvModule from "@techstark/opencv-js";

/**
 * O módulo Emscripten do OpenCV.js tem um método `then`. Ao ser devolvido por
 * um `import()` dinâmico, o JavaScript trata-o como uma Promise e volta a
 * resolvê-lo para sempre — a página congela. Este módulo ESM só exporta o
 * objecto, já sem `then`, para poder ser carregado com `import()` em segurança.
 */
const runtime = openCvModule as typeof openCvModule & { then?: unknown };
delete runtime.then;

export default runtime;
