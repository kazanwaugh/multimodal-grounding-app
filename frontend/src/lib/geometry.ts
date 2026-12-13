export type Rect = {x:number; y:number; width:number; height:number};
export type Coords = readonly [number,number,number,number];

export function contain(naturalWidth:number,naturalHeight:number,width:number,height:number):Rect {
  const scale=Math.min(width/naturalWidth,height/naturalHeight);
  const w=naturalWidth*scale,h=naturalHeight*scale;
  return {x:(width-w)/2,y:(height-h)/2,width:w,height:h};
}

export function project([y1,x1,y2,x2]:Coords, image:Rect):Coords {
  return [image.y+y1*image.height/1000, image.x+x1*image.width/1000,
          image.y+y2*image.height/1000, image.x+x2*image.width/1000];
}
