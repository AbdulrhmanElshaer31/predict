import { Router } from 'express';
import { predict } from './predict.controller.js';
import { validateHouse } from './predict.validation.js';

const router = Router();

router.post('/', validateHouse, predict);

export default router;
