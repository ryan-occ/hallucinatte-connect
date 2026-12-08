# Examples

One folder per target. Each example:

- has its own README stating the exact package versions it was tested with and the date;
- pins those versions (Dependabot opens security updates only; a bump must also update the README's table and date);
- defaults to the read tools and reads any key from `HALLUCINATTE_KEY`;
- has a test that runs against the mock café with no model in the loop.

The status table in the main README says which ones are built and what they were tested against.
