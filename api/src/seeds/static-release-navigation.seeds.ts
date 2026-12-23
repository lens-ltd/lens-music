import { DataSource, In, Not } from "typeorm";
import { RELEASE_STATIC_NAVIGATION_STEPS } from "../constants/static-release-navigation.constants";
import { StaticReleaseNavigation } from "../entities/static-release-navigation.entity";
import logger from "../utils/logger";

/** Steps keep their id between runs: the progress of every release points at it. */
export const seedStaticReleaseNavigation = async (dataSource: DataSource) => {
    const repo = dataSource.getRepository(StaticReleaseNavigation);
    const seedLog = logger.child({ seed: 'staticReleaseNavigation' });

    await repo.delete({ stepName: Not(In(RELEASE_STATIC_NAVIGATION_STEPS.map((step) => step.stepName))) });
    const existing = await repo.find();
    await repo.save(
        RELEASE_STATIC_NAVIGATION_STEPS.map((step) => ({
            ...existing.find((saved) => saved.stepName === step.stepName),
            ...step,
        })),
    );

    seedLog.info(`Seeded ${RELEASE_STATIC_NAVIGATION_STEPS.length} static release navigation records`);
};
