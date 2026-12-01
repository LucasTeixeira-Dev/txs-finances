import { describe, expect, it } from "vitest";
import { caminhoFoto, caminhoFotoValido, recorteQuadrado } from "../src/lib/imagem";

const ID = "11111111-1111-1111-1111-111111111111";

describe("foto de perfil", () => {
  it("recorta o quadrado central", () => {
    expect(recorteQuadrado(4000, 3000)).toEqual({ sx: 500, sy: 0, lado: 3000 }); // paisagem
    expect(recorteQuadrado(1080, 1920)).toEqual({ sx: 0, sy: 420, lado: 1080 }); // retrato do celular
    expect(recorteQuadrado(256, 256)).toEqual({ sx: 0, sy: 0, lado: 256 });
    expect(recorteQuadrado(301, 300)).toEqual({ sx: 0, sy: 0, lado: 300 });
  });
  it("caminho sempre na pasta da pessoa", () => {
    const c = caminhoFoto(ID, 1796166788978, "webp");
    expect(c).toBe(`${ID}/1796166788978.webp`);
    expect(caminhoFotoValido(ID, c)).toBe(true);
  });
  it("recusa caminho de outra pessoa ou estranho", () => {
    expect(caminhoFotoValido(ID, "22222222-2222-2222-2222-222222222222/1796166788978.webp")).toBe(false);
    expect(caminhoFotoValido(ID, `${ID}/../x.webp`)).toBe(false);
    expect(caminhoFotoValido(ID, `${ID}/1796166788978.png`)).toBe(false);
    expect(caminhoFotoValido(ID, `${ID}/a/1796166788978.webp`)).toBe(false);
  });
});
