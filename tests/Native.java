import net.minecraft.SharedConstants;
import net.minecraft.server.Bootstrap;
import net.minecraft.data.registries.VanillaRegistries;
import net.minecraft.core.registries.Registries;
import net.minecraft.world.level.levelgen.*;
import net.minecraft.world.level.levelgen.structure.placement.*;
import java.io.*;
class Native {
 public static void main(String[] args) throws Exception{
  SharedConstants.tryDetectVersion();Bootstrap.bootStrap();
  var lookup=VanillaRegistries.createWorldLookup();
  var sets=lookup.lookupOrThrow(Registries.STRUCTURE_SET).listElements().toList();
  try(PrintWriter out=new PrintWriter("native.tsv")){
   for(long seed:new long[]{0,42,-134205906978L,Long.MIN_VALUE,Long.MAX_VALUE,3515201313347228787L}) {
    for(var set:sets){
     if(!(set.value().placement() instanceof RandomSpreadStructurePlacement sp))continue;
     for(int j=-4;j<5;j++){
      var p=sp.getPotentialStructureChunk(seed,j*sp.spacing(),(3-j)*sp.spacing());
      out.println("S "+seed+" "+set.key().identifier().getPath()+" "+j+" "+(3-j)+" "+p.x()+" "+p.z());
     }
    }
    for(int j=-256;j<256;j++){
     int x=(j*10571)%1874300,z=(j*27827)%1874300;
     out.println("L "+seed+" "+x+" "+z+" "+(WorldgenRandom.seedSlimeChunk(x,z,seed,987234911L).nextInt(10)==0?1:0));
    }
    for(int dim=-1;dim<=0;dim++){
     var settings=lookup.lookupOrThrow(Registries.NOISE_SETTINGS).getOrThrow(dim==0?NoiseGeneratorSettings.OVERWORLD:NoiseGeneratorSettings.NETHER).value();
     var state=RandomState.create(lookup.lookupOrThrow(Registries.NOISE),seed,settings);
     var sampler=state.createClimateSampler(net.minecraft.world.level.levelgen.densityfunction.SamplerContext.EMPTY_UNCACHED);
     for(int j=0;j<128;j++){
      int x=j*157%2048-1024,z=j*197%2048-1024,y=dim==0?j*8%224-64:j*8%128;
      var c=sampler.sample(x,0,z);
      if(dim==0)out.println("C "+seed+" "+x*4+" "+z*4+" "+c.temperature()+" "+c.humidity()+" "+c.continentalness()+" "+c.erosion()+" "+c.depth()+" "+c.weirdness());
      float d=state.sampleBlockValueUncached(settings.noiseRouter().finalDensity(),x*4,y,z*4);
      out.println("D "+seed+" "+dim+" "+x*4+" "+y+" "+z*4+" "+(d>0?1:0));
     }
    }
   }
  }
 }
}
