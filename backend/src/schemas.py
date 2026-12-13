from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

Coord = Annotated[int, Field(strict=True, ge=0, le=1000)]


class GroundedBox(BaseModel):
    model_config = ConfigDict(extra="forbid")
    label: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
    box_2d: tuple[Coord, Coord, Coord, Coord]
    severity: Literal["LOW", "MED", "HIGH"]

    @model_validator(mode="after")
    def require_area(self):
        ymin, xmin, ymax, xmax = self.box_2d
        if ymin >= ymax or xmin >= xmax:
            raise ValueError("Box corners must be ordered and enclose a positive area")
        return self
