/* Java feature predictions and sampled noise. All coordinates are blocks unless marked chunk or region. */
#include <string.h>
#include "finders.h"
static TerrainNoise terrain;
static Generator *g=&terrain.g;
static StrongholdIter sh;
static int32_t rec[6];
static int version_id(int v) {
 switch(v) {
 case 11802:return MC_1_18_2; case 11902:return MC_1_19_2; case 11904:return MC_1_19_4;
 case 12006:return MC_1_20_6; case 12101:return MC_1_21_1; case 12103:return MC_1_21_3;
 case 12104:return MC_1_21_WD; case 12111:return MC_1_21_11; case 260102:return MC_26_1;
 case 260200:return MC_26_2; case 260300:return MC_26_3; case 260400: case 260401:return MC_26_4; default:return 0;
 }
}
int init_world(int version,int dim,int64_t seed){
 int mc=version_id(version);
 if(!mc||dim < -1||dim>1) return 0;
 memset(&terrain,0,sizeof terrain);
 setupTerrainNoise(&terrain,mc,0);
 initTerrainNoise(&terrain,seed,dim);
 return g->dim==dim && g->mc==mc;
}
int spacing(int type){
 StructureConfig c;
 if(!getStructureConfig(type,g->mc,&c)||c.dim!=g->dim)return 0;
 return c.regionSize*16;
}
int slime(int cx,int cz){return isSlimeChunk(g->seed,cx,cz);}
int32_t *point(int type,int rx,int rz,int verify) {
 Pos p; int bio=0,flag=0;
 if(type==0)p=estimateSpawn(g,NULL);
 else if(type==27){
  if(rx==0)initFirstStronghold(&sh,g->mc,g->seed);
  nextStronghold(&sh,g);p=sh.pos;
 }else{
  if(!getStructurePos(type,g->mc,g->seed,rx,rz,&p))return NULL;
  if(verify){
   bio=isViableStructurePos(type,g,p.x,p.z,0);
   if(!bio)return NULL;
   if(g->dim==0 && !isViableStructureTerrain(type,g,p.x,p.z))return NULL;
   if(type==End_City && !isViableEndCityTerrain(g,&terrain.sn,p.x,p.z))return NULL;
   if(type==Village||type==Igloo||type==Bastion||type==Ruined_Portal||type==Ruined_Portal_N){
    StructureVariant v;
    if(getVariant(&v,type,g->mc,g->seed,p.x,p.z,bio))flag=1+v.abandoned+2*v.basement+4*v.giant+8*v.start;
   }
  }
  if(type!=Treasure){p.x=(p.x&~15)+8;p.z=(p.z&~15)+8;}
 }
 rec[0]=p.x;rec[1]=p.z;rec[2]=bio;rec[3]=flag;
 return rec;
}
int sample_layer(int mode,int x,int y,int z){
 if(mode>=0 && mode<6 && g->dim==0) {
  int64_t np[6];
  sampleBiomeNoise(&g->bn,np,x>>2,mode==4?0:y>>2,z>>2,0,0);
  return mode==4?(int)(np[4]/76.):(int)np[mode];
 }
 if(mode==6 && g->dim==0) {
  double ds[49];sampleNoiseColumn(&terrain,x>>2,z>>2,0,48,ds);
  return generateColumn(NULL,ds,ds,ds,ds,0,48,8,0,0,INTERP_1_18,-64,1)-1;
 }
 if(mode==7 && g->dim!=1){
  int m=g->dim==0?-64:0,k=(y-m)>>3;
  if(k<0||k>=(g->dim==0?48:16))return -99999;
  double ds[2];sampleNoiseColumn(&terrain,x>>2,z>>2,k,k+1,ds);
  return (ds[0]*(8-(y&7))+ds[1]*(y&7))>0?1:0;
 }
 return -99999;
}
#include "features/stronghold.h"
/* Only X/Z bounds are meaningful. The library omits final vertical placement. */
int32_t *room(int cx, int cz) {
 if(g->dim!=0)return NULL;
 static Piece pieces[1024];
 memset(pieces,0,sizeof pieces);
 int n=getStrongholdPieces(pieces,1024,g->mc,g->seed,cx,cz);
 if(n<1||n>=1024)return NULL;
 for(int i=0;i<n;i++)if(pieces[i].type==SH_PORTAL_ROOM){
  rec[0]=pieces[i].bb0.x;rec[1]=pieces[i].bb0.z;
  rec[2]=pieces[i].bb1.x;rec[3]=pieces[i].bb1.z;
  return rec;
 }
 return NULL;
}
