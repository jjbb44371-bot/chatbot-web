import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { RateLimitGuard } from "./common/rate-limit.guard";
import { LegacyModule } from "./common/legacy.module";
import { AuthModule } from "./modules/auth/auth.module";
import { ChatModule } from "./modules/chat/chat.module";
import { CodingModule } from "./modules/coding/coding.module";
import { StaticModule } from "./modules/static/static.module";
import { BootstrapService } from "./modules/bootstrap/bootstrap.service";

@Module({
  imports: [LegacyModule, AuthModule, ChatModule, CodingModule, StaticModule],
  providers: [BootstrapService, { provide: APP_GUARD, useClass: RateLimitGuard }],
  exports: [BootstrapService],
})
export class AppModule {}
