// The atlas shader samples political ownership on the same sphere as terrain.
// The terrain renderer uses its own shader and leaves this texture unit free.
const TEXTURE_UNIT = 16;

export class PoliticalTint {
  constructor(gl, program) {
    this.gl = gl;
    this.texture = gl.createTexture();
    this.enabled = gl.getUniformLocation(program, 'politicalColors');
    gl.uniform1i(gl.getUniformLocation(program, 'politicalTint'), TEXTURE_UNIT);
    gl.activeTexture(gl.TEXTURE0 + TEXTURE_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.setModel(null);
  }

  setModel(model) {
    if(this.model===model)return;
    if(this.model&&model&&this.model.ownership===model.ownership&&this.model.states.length===model.states.length&&
       this.model.states.every((state,i)=>state.source.color===model.states[i].source.color)){
      this.model=model;
      return;
    }
    this.model = model;
    this.uploaded = false;
    this.theme = null;
    this.upload(1, 1, new Uint8Array(4));
  }

  upload(width, height, pixels, linear=false) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + TEXTURE_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    const filter=linear?gl.LINEAR:gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    gl.activeTexture(gl.TEXTURE0);
  }

  bind(show,theme=null,polygons=false) {
    const model = this.model;
    this.gl.activeTexture(this.gl.TEXTURE0 + TEXTURE_UNIT);
    this.gl.bindTexture(this.gl.TEXTURE_2D, this.texture);
    this.gl.activeTexture(this.gl.TEXTURE0);
    if(polygons){
      this.gl.uniform1i(this.enabled,3);
      return;
    }
    if(theme){
      if(this.theme!==theme||this.uploaded)this.upload(theme.width,theme.height,theme.pixels,true);
      this.theme=theme;
      this.uploaded=false;
      this.gl.uniform1i(this.enabled,2);
      return;
    }
    this.theme=null;
    const enabled = Boolean(show && model?.ownership.length);
    if (enabled && !this.uploaded) {
      const canvas = document.createElement('canvas');
      canvas.width = 1;
      canvas.height = 1;
      const context = canvas.getContext('2d', {willReadFrequently: true});
      const palette = new Uint32Array(model.states.length + 1);
      for (const [index, state] of model.states.entries()) {
        context.clearRect(0, 0, 1, 1);
        context.fillStyle = 'transparent';
        if (typeof state.source.color === 'string') context.fillStyle = state.source.color;
        context.fillRect(0, 0, 1, 1);
        palette[index + 1] = new Uint32Array(context.getImageData(0, 0, 1, 1).data.buffer)[0];
      }
      const pixels = new Uint32Array(model.ownership.length);
      for (let index = 0; index < pixels.length; index++) pixels[index] = palette[model.ownership[index]];
      this.upload(model.width, model.height, new Uint8Array(pixels.buffer));
      this.uploaded = true;
    }
    this.gl.uniform1i(this.enabled, Number(enabled));
  }
}
