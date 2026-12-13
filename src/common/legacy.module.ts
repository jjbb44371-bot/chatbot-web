import { Global, Module } from "@nestjs/common";
import { LegacyCoreService } from "./legacy-core.service";

@Global()
@Module({
  providers: [LegacyCoreService],
  exports: [LegacyCoreService],
})
export class LegacyModule {}
