import { Injectable } from "@nestjs/common";
import { LegacyCoreService } from "../../common/legacy-core.service";

/* Việc nền lúc khởi động (trước đây nằm ở cuối src/server.js):
   bộ hẹn giờ chạy tác vụ đã hẹn và tải mới nguồn kỹ năng toàn cục. */
@Injectable()
export class BootstrapService {
  constructor(private readonly legacy: LegacyCoreService) {}

  async start(getPort: () => number): Promise<void> {
    const schedules = await this.legacy.load("src/schedules.js");
    schedules.startScheduleTimer(getPort);
    /* Lệnh nền còn "running" trong DB thuộc tiến trình cũ đã chết. */
    const jobs = await this.legacy.load("coding-agent/src/services/background-jobs.js");
    jobs.recoverInterruptedJobs?.();
    const skills = await this.legacy.load("coding-agent/src/services/skills.js");
    skills.refreshSkillSources(null).catch(() => {});
  }
}
