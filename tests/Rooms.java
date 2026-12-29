import net.minecraft.SharedConstants;
import net.minecraft.server.Bootstrap;
import net.minecraft.world.level.levelgen.*;
import net.minecraft.world.level.levelgen.structure.pieces.StructurePiecesBuilder;
import net.minecraft.world.level.levelgen.structure.structures.StrongholdPieces;
import java.io.PrintWriter;
class Rooms {
 public static void main(String[] args) throws Exception {
  SharedConstants.tryDetectVersion();
  Bootstrap.bootStrap();
  try(PrintWriter out=new PrintWriter("rooms.tsv")){
   for(long s:new long[]{0,42,-134205906978L,Long.MIN_VALUE,Long.MAX_VALUE,3515201313347228787L}){
    for(int j=0;j<24;j++){
     int x=j*71%1769-892,z=j*337%925-412;
     var rnd=new WorldgenRandom(new LegacyRandomSource(0L));
     for(int attempt=0;attempt<100;attempt++){
      rnd.setLargeFeatureSeed(s+attempt,x,z);
      StrongholdPieces.resetPieces();
      var builder=new StructurePiecesBuilder();
      var start=new StrongholdPieces.StartPiece(rnd,x*16+2,z*16+2);
      builder.addPiece(start);start.addChildren(start,builder,rnd);
      var queue=start.pendingChildren;
      while(!queue.isEmpty())queue.remove(rnd.nextInt(queue.size())).addChildren(start,builder,rnd);
      if(start.portalRoomPiece==null)continue;
      var room=start.portalRoomPiece.getBoundingBox();
      out.println(s+" "+x+" "+z+" "+room.minX()+" "+room.minZ()+" "+room.maxX()+" "+room.maxZ());break;
     }
    }
   }
  }
 }
}
