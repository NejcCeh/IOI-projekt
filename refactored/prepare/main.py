"""Creates the two files the page needs. Run: python refactored/prepare/main.py"""
from load import load_results
from tables import build_data
from world_map import build_world
from write import write_json


def main():
    results = load_results()
    write_json("data.json", build_data(results))
    write_json("world.json", build_world())


if __name__ == "__main__":
    main()
