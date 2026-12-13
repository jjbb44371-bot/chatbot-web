import { Module } from "@nestjs/common";
import { CodingController, CodingPreviewController } from "./coding.controller";
import { CodingService } from "./coding.service";
import { AuthGuard } from "../../common/auth.guard";

@Module({
  controllers: [CodingController, CodingPreviewController],
  providers: [CodingService, AuthGuard],
  exports: [CodingService],
})
export class CodingModule {}
