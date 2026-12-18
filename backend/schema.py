"""Validation at the API boundary. One workspace represents one business unit."""

from datetime import date
from typing import Annotated, Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator, StringConstraints


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


Name = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)
]
Positive = Annotated[float, Field(ge=0.000001, le=1e6)]
Money = Annotated[float, Field(ge=0, le=1e8)]


class Day(Model):
    date: date
    demand: int = Field(ge=0, le=1000000)
    sales: Money
    labor: Money
    other: Money
    hourly: list[Annotated[int, Field(ge=0)]] = Field(
        default_factory=list, max_length=24
    )

    @model_validator(mode="after")
    def check(self):
        if self.hourly and sum(self.hourly) != self.demand:
            raise ValueError("Hourly counts must sum to daily demand")
        return self


class History(Model):
    days: list[Day] = Field(min_length=28, max_length=1095)
    method: Literal[
        "Auto",
        "Naive",
        "Seasonal naive",
        "Moving average",
        "SES",
        "Holt-Winters",
        "ARIMA",
    ] = "Auto"

    @model_validator(mode="after")
    def check(self):
        for a, b in zip(self.days, self.days[1:]):
            if (b.date - a.date).days != 1:
                raise ValueError("Dates must be unique, consecutive and ascending")
        if not any(d.demand for d in self.days):
            raise ValueError("At least one day must have demand")
        if self.days[0].date.year < 1900 or self.days[-1].date.year > 9998:
            raise ValueError("Date out of range")
        return self


class Service(Model):
    minutes: float = Field(ge=0.1, le=120)
    stations: int = Field(ge=1, le=30)
    wage: Positive
    target: float = Field(ge=0.01, le=120)
    hours: int = Field(ge=2, le=24, multiple_of=2)


class Queue(Service):
    rate: float = Field(ge=0.001, le=10000)
    dist: Literal["Exponential", "Fixed", "Erlang"]
    shape: int = Field(ge=1, le=50)


class Staff(Model):
    name: Name
    role: Name
    skills: list[Name] = Field(max_length=12)
    wage: Positive
    minimum: int = Field(ge=0, le=168)
    maximum: int = Field(ge=0, le=168)
    availability: list[Literal["Both", "Early", "Late", "Off"]] = Field(
        min_length=7, max_length=7
    )


class Roster(Service):
    team: list[Staff] = Field(min_length=1, max_length=50)
    rates: list[Annotated[float, Field(ge=0, le=1e6)]] = Field(
        min_length=14, max_length=14
    )
    start: int = Field(ge=0, le=22)
    rest: float = Field(ge=0, le=24)
    minimum: int = Field(ge=1, le=30)
    skill: str = Field(max_length=60)
    fairness: float = Field(ge=0, le=100)
    overrides: list[Annotated[int, Field(ge=0, le=50)]] = Field(
        min_length=14, max_length=14
    )
    locks: dict[str, bool] = Field(default_factory=dict, max_length=700)

    @model_validator(mode="after")
    def check(self):
        if self.start + self.hours > 24:
            raise ValueError("Operating hours extend beyond midnight")
        if len({x.name.casefold() for x in self.team}) != len(self.team):
            raise ValueError("Employee names must be unique")
        if not self.locks.keys() <= {
            f"{i}-{j}" for i in range(len(self.team)) for j in range(14)
        }:
            raise ValueError("Unknown shift lock")
        return self


class Item(Model):
    sku: Name
    name: Name
    stock: Money
    usage: float = Field(ge=0.000001, le=100)
    price: Positive
    lead: float = Field(ge=0, le=365)
    deviation: float = Field(ge=0, le=120)
    order: Positive
    holding: Positive
    cover: float = Field(default=0, ge=0, le=365)


class Stage(Model):
    name: Name
    group: int = Field(ge=1, le=50)
    minutes: float = Field(ge=0.01, le=1440)
    resources: int = Field(ge=1, le=100)


class Change(Model):
    name: Name
    demand: float = Field(ge=-95, le=500)
    wage: float = Field(ge=-95, le=500)
    delay: float = Field(ge=0, le=365)
    speed: float = Field(ge=-95, le=500)
    extra: int = Field(ge=-29, le=29)
    hours: int = Field(ge=-22, le=22)
    absent: str = Field(max_length=60)
    ordering: float = Field(ge=-95, le=500)
    loss: float = Field(ge=0, le=100)


class Plan(Service):
    items: list[Item] = Field(min_length=1, max_length=100)
    stages: list[Stage] = Field(min_length=1, max_length=50)
    level: float = Field(ge=0.5, le=0.9999)
    daily: Annotated[float, Field(ge=0, le=1e6)]
    sigma: Money
    rate: Annotated[float, Field(ge=0, le=1e6)]
    overhead: Money
    changes: list[Change] = Field(default_factory=list, max_length=10)

    @model_validator(mode="after")
    def check(self):
        for items in (
            [x.sku for x in self.items],
            [x.name for x in self.stages],
            [x.name for x in self.changes],
        ):
            if len(set(s.casefold() for s in items)) != len(items):
                raise ValueError("Use unique SKUs, stage names and scenario names")
        for x in self.changes:
            if (
                not 1 <= self.stations + x.extra - int(bool(x.absent)) <= 30
                or not 1 <= self.hours + x.hours <= 24
            ):
                raise ValueError(f"{x.name} must leave 1–30 stations and 1–24 hours")
        return self
