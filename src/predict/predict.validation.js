import { z } from 'zod';

export const houseSchema = z.object({
  sqft_living: z.number().positive(),
  bedrooms: z.number().int().min(0),
  bathrooms: z.number().min(0),
  floors: z.number().positive(),
  yr_built: z.number().int().min(1800),
  condition: z.number().int().min(1).max(5),
});

export function validateHouse(req, res, next) {
  const result = houseSchema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      success: false,
      message: 'Validation error',
      errors: result.error.issues.map((issue) => ({
        field: issue.path.join('.') || 'body',
        message: issue.message,
      })),
    });
  }

  req.body = result.data;
  return next();
}
