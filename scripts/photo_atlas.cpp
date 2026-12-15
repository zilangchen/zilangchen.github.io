// Compile the public-domain Natural Earth grid and polygons to Web Mercator.
// Source coordinates are equirectangular. Keep a little ocean past the dateline
// for the overview so New Zealand and Alaska have space for photographic pins.
#include <CoreGraphics/CoreGraphics.h>
#include <tiffio.h>
#include <webp/encode.h>
#include <cstdio>
#include <cmath>
#include <algorithm>
#include <vector>
#include <cstdint>
#include <cassert>
#include <cstring>
#ifdef NDEBUG
#error "Keep assertions enabled for file and input checks"
#endif
using namespace std;
constexpr int W=4096, H=3584, R=3584, M=(W-R)/2;
using B=uint8_t;
struct Ink {
  float r,g,b;
  Ink operator+(Ink v) const {return {r+v.r,g+v.g,b+v.b};}
  Ink operator*(float k) const {return {r*k,g*k,b*k};}
};
float unit(float x) {return clamp(x,0.f,1.f);}
Ink mix(Ink a,Ink b,float t){t=unit(t);return a*(1-t)+b*t;}
B channel(float x){return (B)clamp(int(round(x)),0,255);}

struct Mask {
 vector<B> data; CGContextRef c;
 Mask():data(R*R) {
   auto gray=CGColorSpaceCreateDeviceGray();
   c=CGBitmapContextCreate(data.data(),R,R,8,R,gray,kCGImageAlphaNone);
   CGColorSpaceRelease(gray);assert(c);
 }
 ~Mask(){CGContextRelease(c);}
 void draw(const char *name,int color,float line=0){
   FILE *fp=fopen(name,"rb");assert(fp);fseek(fp,100,SEEK_SET);
   uint32_t header[2];
   CGContextSetGrayFillColor(c,color,1);
   CGContextSetGrayStrokeColor(c,color,1);
   CGContextSetLineWidth(c,line);
   while(fread(header,4,2,fp)==2){
     int size=__builtin_bswap32(header[1])*2;
     vector<B> buf(size);assert(fread(buf.data(),1,size,fp)==(size_t)size);
     auto ints=(const int32_t*)buf.data();
     if(ints[0]==0)continue;
     assert(ints[0]==3||ints[0]==5);
     int n=ints[9],count=ints[10];auto parts=ints+11;
     auto p=buf.data()+44+4*n;
     CGContextBeginPath(c);
     for(int k=0;k<n;k++){
       for(int j=parts[k];j<(k+1<n?parts[k+1]:count);j++){
         double lon,lat;
         memcpy(&lon,p+16*j,8);memcpy(&lat,p+16*j+8,8);
         double x=(lon+180)/360*R,y=(.5+asinh(tan(clamp(lat,-86.,86.)*M_PI/180))/(2*M_PI))*R;
         if(j==parts[k]) CGContextMoveToPoint(c,x,y);else CGContextAddLineToPoint(c,x,y);
       }
       if(!line) CGContextClosePath(c);
     }
     if(line)CGContextStrokePath(c);else CGContextEOFillPath(c);
   }
   fclose(fp);
 }
 float at(int x,int y)const{return data[clamp(y,0,R-1)*R+(x+R)%R]/255.f;}
};
int main(){
 auto height=TIFFOpen("GRAY_LR_SR_OB.tif","r");assert(height);
 uint32_t width,rows;
 TIFFGetField(height,TIFFTAG_IMAGEWIDTH,&width);
 TIFFGetField(height,TIFFTAG_IMAGELENGTH,&rows);
 assert(width==16200&&rows==8100);
 vector<B> raw(width*rows);
 for(uint32_t y=0;y<rows;y++) assert(TIFFReadScanline(height,raw.data()+width*y,y)==1);
 TIFFClose(height);
 Mask land,coast;
 land.draw("ne_50m_land.shp",1);land.draw("ne_50m_lakes.shp",0);
 coast.draw("ne_50m_land.shp",1,1.55);coast.draw("ne_50m_lakes.shp",1,1.05);
 vector<float> grid(R*R);
 for(int y=0;y<R;y++){
   auto lat=[](double y){return atan(sinh(M_PI*(1-2*y/R)))*180/M_PI;};
   int y0=round((90-lat(y))*45),y1=max(y0+1,(int)round((90-lat(y+1))*45));
   for(int x=0;x<R;x++){
     int x0=round(double(x)*width/R),x1=round(double(x+1)*width/R);
     int sum=0;
     for(int a=y0;a<y1;a++)for(int b=x0;b<x1;b++)sum+=raw[a*width+b];
     grid[y*R+x]=float(sum)/((x1-x0)*(y1-y0));
   }
 }
 vector<float> avg=grid,scratch(R*R);
 for(int pass=0;pass<3;pass++){
   for(int y=0;y<R;y++)for(int x=0;x<R;x++){
     float sum=0;for(int k=-6;k<=6;k++)sum+=avg[y*R+(x+k+R)%R];
     scratch[y*R+x]=sum/13;
   }
   for(int y=0;y<R;y++)for(int x=0;x<R;x++){
     float sum=0;for(int k=-6;k<=6;k++)sum+=scratch[clamp(y+k,0,R-1)*R+x];
     avg[y*R+x]=sum/13;
   }
 }
 vector<B> out(W*H*3);
 for(int night=0;night<=1;night++){
   for(int y=0;y<H;y++)for(int u=0;u<W;u++){
     int x=(u-M+R)%R;
     float v=grid[y*R+x],a=avg[y*R+x];
     float shelf=unit((v-83)/24);
     float hills=unit((a-148)/42);
     float highlight=clamp(.98f*(v-a),-66.f,47.f);
     Ink paper=night?Ink{61,78,103}:Ink{248,247,241};
     Ink ridge=night?Ink{92,109,133}:Ink{218,207,187};
     Ink continent=mix(paper,ridge,hills);
     continent=continent+Ink{1,.96,.87}*(highlight*(night?.95:1.08));
     Ink sea=mix(night?Ink{15,26,48}:Ink{162,191,215},night?Ink{32,56,83}:Ink{214,232,239},shelf);
     sea=sea+Ink{1,1,.94}*(clamp(v-a,-15.f,14.f)*(night?.44:.85));
     Ink ink=mix(sea,continent,land.at(x,y));
     ink=mix(ink,night?Ink{139,164,191}:Ink{92,127,149},coast.at(x,y)*(night?.54:.57));
     int i=(y*W+u)*3;
     out[i]=channel(ink.r);out[i+1]=channel(ink.g);out[i+2]=channel(ink.b);
   }
   uint8_t* encoded=nullptr;
   size_t len=WebPEncodeRGB(out.data(),W,H,3*W,87,&encoded);assert(len);
   FILE* f=fopen(night?"twilight.webp":"daylight.webp","wbx");assert(f);
   assert(fwrite(encoded,1,len,f)==len);assert(fclose(f)==0);WebPFree(encoded);
   printf("%zu bytes\n",len);
 }
}
