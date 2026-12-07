import { SetMetadata } from "@nestjs/common";

/** Routes are private by default; `@Public()` opts one out. Forgetting it fails closed. */
export const IS_PUBLIC = "auth:public";
export const Public = () => SetMetadata(IS_PUBLIC, true);
